import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin, requireUser } from "./auth";
import {
  distanceMeters,
  MAX_NEARBY_RADIUS_METERS,
  nearbyCells,
} from "./geo";

const status = v.union(
  v.literal("pending"),
  v.literal("delivered"),
  v.literal("dismissed"),
);

export const mine = query({
  args: {
    status: v.optional(status),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("proximityAlerts")
      .withIndex("by_targetUserId_and_status", (q) =>
        q.eq("targetUserId", user._id).eq("status", args.status ?? "pending"),
      )
      .take(args.limit ?? 50);
  },
});

export const create = mutation({
  args: {
    crimeReportId: v.id("crimeReports"),
    targetUserId: v.id("users"),
    distanceMeters: v.number(),
    radiusMeters: v.number(),
    metadata: v.optional(v.record(v.string(), v.any())),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db
      .query("proximityAlerts")
      .withIndex("by_crimeReportId_and_targetUserId", (q) =>
        q.eq("crimeReportId", args.crimeReportId).eq("targetUserId", args.targetUserId),
      )
      .unique();
    if (existing !== null) {
      return existing._id;
    }

    return await ctx.db.insert("proximityAlerts", {
      crimeReportId: args.crimeReportId,
      targetUserId: args.targetUserId,
      distanceMeters: args.distanceMeters,
      radiusMeters: args.radiusMeters,
      status: "pending",
      metadata: args.metadata,
    });
  },
});

export const updateStatus = mutation({
  args: {
    proximityAlertId: v.id("proximityAlerts"),
    status,
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const alert = await ctx.db.get(args.proximityAlertId);
    if (alert === null) {
      return null;
    }
    if (alert.targetUserId !== user._id && user.role !== "admin" && user.role !== "super_admin") {
      throw new Error("Unauthorized");
    }
    await ctx.db.patch(args.proximityAlertId, {
      status: args.status,
      deliveredAt: args.status === "delivered" ? Date.now() : alert.deliveredAt,
    });
    return await ctx.db.get(args.proximityAlertId);
  },
});

// Only locations reported this recently count as "the user is here now".
const LOCATION_FRESHNESS_MS = 6 * 60 * 60 * 1000;
const USERS_PER_CELL = 100;

/**
 * Notifies users whose last known location is within `radiusMeters` of a new
 * crime report. Scheduled by `crimeReports.create`.
 */
export const notifyNearbyUsers = internalMutation({
  args: {
    crimeReportId: v.id("crimeReports"),
    radiusMeters: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.crimeReportId);
    if (
      report === null ||
      report.latitude === undefined ||
      report.longitude === undefined
    ) {
      return null;
    }
    const origin = { latitude: report.latitude, longitude: report.longitude };
    const radiusMeters = Math.min(
      args.radiusMeters ?? 1_500,
      MAX_NEARBY_RADIUS_METERS,
    );
    const since = Date.now() - LOCATION_FRESHNESS_MS;

    for (const cell of nearbyCells(origin)) {
      const locations = await ctx.db
        .query("userLocations")
        .withIndex("by_cell_and_updatedAt", (q) =>
          q.eq("cell", cell).gte("updatedAt", since),
        )
        .take(USERS_PER_CELL);

      for (const location of locations) {
        if (location.userId === report.userId) {
          continue;
        }
        const distance = distanceMeters(origin, location);
        if (distance > radiusMeters) {
          continue;
        }
        const existing = await ctx.db
          .query("proximityAlerts")
          .withIndex("by_crimeReportId_and_targetUserId", (q) =>
            q
              .eq("crimeReportId", report._id)
              .eq("targetUserId", location.userId),
          )
          .unique();
        if (existing !== null) {
          continue;
        }

        await ctx.db.insert("proximityAlerts", {
          crimeReportId: report._id,
          targetUserId: location.userId,
          distanceMeters: Math.round(distance),
          radiusMeters,
          status: "pending",
        });
        await ctx.db.insert("notifications", {
          userId: location.userId,
          type: "crime_nearby",
          title: "Incident reported near you",
          message: `${report.crimeType.replace(/_/g, " ")} reported about ${formatDistance(distance)} from your location. Stay alert.`,
          isRead: false,
          relatedEntityId: report._id,
          relatedEntityType: "crimeReports",
          actionUrl: "/alerts",
        });
      }
    }
    return null;
  },
});

function formatDistance(meters: number) {
  return meters < 1_000
    ? `${Math.max(50, Math.round(meters / 50) * 50)} m`
    : `${(meters / 1_000).toFixed(1)} km`;
}
