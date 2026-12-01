import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  adminRegionScope,
  assertAdminCanAccessRegion,
  requireAdmin,
  requireSuperAdmin,
  getActiveUser,
  requireUser,
} from "./auth";
import { canonicalRegion } from "./regions";
import {
  distanceMeters,
  isValidLatLng,
  type LatLng,
  pointInPolygon,
  polygonBoundingCircle,
} from "./geo";

const riskLevel = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("critical"),
);

const polygonPoint = v.object({
  latitude: v.number(),
  longitude: v.number(),
});

export const active = query({
  args: {
    paginationOpts: paginationOptsValidator,
    region: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const region = args.region;
    if (region !== undefined) {
      return await ctx.db
        .query("dangerZones")
        .withIndex("by_region_and_isActive", (q) =>
          q.eq("region", region).eq("isActive", true),
        )
        .paginate(args.paginationOpts);
    }

    return await ctx.db
      .query("dangerZones")
      .withIndex("by_isActive_and_riskLevel", (q) => q.eq("isActive", true))
      .paginate(args.paginationOpts);
  },
});

/**
 * Every zone the admin manages, active or not (so deactivated zones can be
 * switched back on). Regional admins see their own region only.
 */
export const listForAdmin = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    if (region !== undefined) {
      return await ctx.db
        .query("dangerZones")
        .withIndex("by_region_and_isActive", (q) => q.eq("region", region))
        .order("desc")
        .paginate(args.paginationOpts);
    }
    return await ctx.db
      .query("dangerZones")
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    geometryType: v.union(v.literal("circle"), v.literal("polygon")),
    centerLatitude: v.optional(v.number()),
    centerLongitude: v.optional(v.number()),
    radiusMeters: v.optional(v.number()),
    polygonPoints: v.optional(v.array(polygonPoint)),
    crimeTypes: v.optional(v.array(v.string())),
    riskLevel,
    warningMessage: v.optional(v.string()),
    safetyTips: v.optional(v.string()),
    activeHours: v.optional(v.array(v.string())),
    isAlwaysActive: v.optional(v.boolean()),
    region: v.optional(v.string()),
    city: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (
      args.geometryType === "circle" &&
      (args.centerLatitude === undefined ||
        args.centerLongitude === undefined ||
        args.radiusMeters === undefined)
    ) {
      throw new Error("Circle danger zones require center and radius");
    }
    if (args.geometryType === "polygon" && args.polygonPoints === undefined) {
      throw new Error("Polygon danger zones require polygon points");
    }
    // Regional admins always create zones in their own region.
    const region =
      adminRegionScope(admin) ?? (await canonicalRegion(ctx, args.region));

    return await ctx.db.insert("dangerZones", {
      name: args.name,
      description: args.description,
      geometryType: args.geometryType,
      centerLatitude: args.centerLatitude,
      centerLongitude: args.centerLongitude,
      radiusMeters: args.radiusMeters,
      polygonPoints: args.polygonPoints ?? [],
      crimeTypes: args.crimeTypes ?? ["general"],
      riskLevel: args.riskLevel,
      warningMessage: args.warningMessage,
      safetyTips: args.safetyTips,
      activeHours: args.activeHours ?? [],
      isAlwaysActive: args.isAlwaysActive ?? true,
      incidentCount: 0,
      region,
      city: args.city,
      isActive: true,
      createdByUserId: admin._id,
      updatedAt: Date.now(),
    });
  },
});

export const setActive = mutation({
  args: {
    dangerZoneId: v.id("dangerZones"),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const zone = await ctx.db.get(args.dangerZoneId);
    if (zone === null) {
      throw new Error("Danger zone not found");
    }
    assertAdminCanAccessRegion(admin, zone.region, { allowUnassigned: false });
    await ctx.db.patch(args.dangerZoneId, {
      isActive: args.isActive,
      updatedAt: Date.now(),
    });
    return await ctx.db.get(args.dangerZoneId);
  },
});

export const remove = mutation({
  args: {
    dangerZoneId: v.id("dangerZones"),
  },
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    await ctx.db.delete(args.dangerZoneId);
    return args.dangerZoneId;
  },
});

type GeofenceZone = {
  id: Id<"dangerZones">;
  name: string;
  riskLevel: Doc<"dangerZones">["riskLevel"];
  warningMessage?: string;
  safetyTips?: string;
  geometryType: Doc<"dangerZones">["geometryType"];
  polygonPoints: LatLng[];
  /** Circle used for OS geofencing (polygons get an enclosing circle). */
  latitude: number;
  longitude: number;
  radiusMeters: number;
  distanceMeters: number;
};

const MIN_GEOFENCE_RADIUS_METERS = 100;
const ZONES_SCANNED = 500;

/**
 * The active danger zones closest to a point, for phone-side geofencing.
 * iOS allows 20 monitored regions per app, so the phone asks for at most 20
 * and re-asks as the user moves.
 */
export const nearby = query({
  args: {
    latitude: v.number(),
    longitude: v.number(),
    limit: v.optional(v.number()),
    maxDistanceMeters: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<GeofenceZone[]> => {
    if ((await getActiveUser(ctx)) === null) {
      return [];
    }
    const origin = { latitude: args.latitude, longitude: args.longitude };
    if (!isValidLatLng(origin)) {
      return [];
    }
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 20);
    const maxDistance = args.maxDistanceMeters ?? 50_000;

    const zones = await ctx.db
      .query("dangerZones")
      .withIndex("by_isActive_and_riskLevel", (q) => q.eq("isActive", true))
      .take(ZONES_SCANNED);

    const results: GeofenceZone[] = [];
    for (const zone of zones) {
      const circle = geofenceCircle(zone);
      if (circle === null) {
        continue;
      }
      const edgeDistance = Math.max(
        0,
        distanceMeters(origin, circle.center) - circle.radiusMeters,
      );
      if (edgeDistance > maxDistance) {
        continue;
      }
      results.push({
        id: zone._id,
        name: zone.name,
        riskLevel: zone.riskLevel,
        warningMessage: zone.warningMessage,
        safetyTips: zone.safetyTips,
        geometryType: zone.geometryType,
        polygonPoints: zone.polygonPoints,
        latitude: circle.center.latitude,
        longitude: circle.center.longitude,
        radiusMeters: circle.radiusMeters,
        distanceMeters: Math.round(edgeDistance),
      });
    }

    return results
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, limit);
  },
});

function geofenceCircle(
  zone: Doc<"dangerZones">,
): { center: LatLng; radiusMeters: number } | null {
  if (zone.geometryType === "polygon" && zone.polygonPoints.length >= 3) {
    const circle = polygonBoundingCircle(zone.polygonPoints);
    return circle === null
      ? null
      : {
          center: circle.center,
          radiusMeters: Math.max(circle.radiusMeters, MIN_GEOFENCE_RADIUS_METERS),
        };
  }
  if (zone.centerLatitude === undefined || zone.centerLongitude === undefined) {
    return null;
  }
  return {
    center: { latitude: zone.centerLatitude, longitude: zone.centerLongitude },
    radiusMeters: Math.max(
      zone.radiusMeters ?? MIN_GEOFENCE_RADIUS_METERS,
      MIN_GEOFENCE_RADIUS_METERS,
    ),
  };
}

// Re-entering the same zone within this window reuses the open entry.
const ENTRY_DEDUPE_MS = 30 * 60 * 1000;

/**
 * Records that the user entered a zone. For polygon zones the point is checked
 * against the real shape (OS geofences only know the enclosing circle), and
 * `inside: false` is returned if they are not actually in it.
 */
export const recordEntry = mutation({
  args: {
    dangerZoneId: v.id("dangerZones"),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const zone = await ctx.db.get(args.dangerZoneId);
    if (zone === null || !zone.isActive) {
      return { inside: false as const };
    }

    if (
      zone.geometryType === "polygon" &&
      zone.polygonPoints.length >= 3 &&
      args.latitude !== undefined &&
      args.longitude !== undefined &&
      !pointInPolygon(
        { latitude: args.latitude, longitude: args.longitude },
        zone.polygonPoints,
      )
    ) {
      return { inside: false as const };
    }

    const alertText = {
      zoneName: zone.name,
      riskLevel: zone.riskLevel,
      message:
        zone.warningMessage ??
        `You are in a ${zone.riskLevel} risk area. Stay alert.`,
    };
    const now = Date.now();
    const [latest] = await ctx.db
      .query("dangerZoneEntries")
      .withIndex("by_userId_and_dangerZoneId_and_enteredAt", (q) =>
        q.eq("userId", user._id).eq("dangerZoneId", zone._id),
      )
      .order("desc")
      .take(1);
    if (
      latest !== undefined &&
      (latest.exitedAt === undefined || now - latest.exitedAt < ENTRY_DEDUPE_MS)
    ) {
      if (latest.exitedAt !== undefined) {
        await ctx.db.patch(latest._id, { exitedAt: undefined });
      }
      return { ...alertText, inside: true, entryId: latest._id, isNew: false };
    }

    const entryId = await ctx.db.insert("dangerZoneEntries", {
      userId: user._id,
      dangerZoneId: zone._id,
      enteredAt: now,
      latitude: args.latitude,
      longitude: args.longitude,
    });
    await ctx.db.insert("notifications", {
      userId: user._id,
      type: "danger_zone_nearby",
      title: `Entered ${zone.name}`,
      message: alertText.message,
      isRead: false,
      relatedEntityId: zone._id,
      relatedEntityType: "dangerZones",
      actionUrl: "/",
    });
    return { ...alertText, inside: true, entryId, isNew: true };
  },
});

export const recordExit = mutation({
  args: {
    dangerZoneId: v.id("dangerZones"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const [latest] = await ctx.db
      .query("dangerZoneEntries")
      .withIndex("by_userId_and_dangerZoneId_and_enteredAt", (q) =>
        q.eq("userId", user._id).eq("dangerZoneId", args.dangerZoneId),
      )
      .order("desc")
      .take(1);
    if (latest !== undefined && latest.exitedAt === undefined) {
      await ctx.db.patch(latest._id, { exitedAt: Date.now() });
    }
    return null;
  },
});
