import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import {
  adminRegionScope,
  assertOwns,
  assertAdminCanAccessRegion,
  getCurrentUser,
  requireAdmin,
  requireUser,
} from "./auth";
import { isValidLatLng } from "./geo";
import { notifyAdmins, notifyUser } from "./notificationHelpers";

const alertType = v.union(
  v.literal("panic"),
  v.literal("medical"),
  v.literal("fire"),
  v.literal("crime_in_progress"),
);

const status = v.union(
  v.literal("active"),
  v.literal("responding"),
  v.literal("resolved"),
  v.literal("false_alarm"),
);

export const trigger = mutation({
  args: {
    type: alertType,
    description: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    accuracy: v.optional(v.number()),
    locationDescription: v.optional(v.string()),
    notifiedContacts: v.optional(v.array(v.string())),
    notifiedServices: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    const emergencyContacts = await ctx.db
      .query("emergencyContacts")
      .withIndex("by_userId_and_isActive", (q) =>
        q.eq("userId", user._id).eq("isActive", true),
      )
      .take(10);
    const senderContact = [
      user.fullName,
      user.phoneNumber ?? undefined,
      user.email,
    ].filter((value): value is string => value !== undefined && value.length > 0);
    const contactDetails = [
      senderContact.length > 0 ? `Sender: ${senderContact.join(" | ")}` : undefined,
      ...emergencyContacts.map(
        (contact) => `${contact.name}: ${contact.phoneNumber}`,
      ),
    ].filter((value): value is string => value !== undefined);

    const alertId = await ctx.db.insert("emergencyAlerts", {
      userId: user._id,
      type: args.type,
      description: args.description,
      latitude: args.latitude,
      longitude: args.longitude,
      locationDescription: args.locationDescription,
      isActive: true,
      triggeredAt: now,
      status: "active",
      notifiedContacts: args.notifiedContacts ?? contactDetails,
      notifiedServices: args.notifiedServices ?? [],
      region: user.region,
      locationAccuracy: args.accuracy,
      lastLocationAt: args.latitude !== undefined ? now : undefined,
      updatedAt: now,
    });

    await notifyAdmins(ctx, {
      type: "emergency_triggered",
      title: "Emergency alert triggered",
      message: `${user.fullName} triggered a ${args.type.replace(/_/g, " ")} alert.`,
      relatedEntityId: alertId,
      relatedEntityType: "emergencyAlerts",
      actionUrl: "/dashboard/emergency",
      // Undefined region notifies every admin, so an SOS is never dropped.
      region: user.region,
    });

    return alertId;
  },
});

export const mine = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("emergencyAlerts")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

/**
 * Active alerts visible to `admin`, newest first. Regional admins see their
 * region plus alerts from users with no region set (so those are never missed).
 */
async function activeAlertsForAdmin(
  ctx: QueryCtx,
  admin: Doc<"users">,
  limit: number,
): Promise<Array<Doc<"emergencyAlerts">>> {
  const region = adminRegionScope(admin);
  if (region === undefined) {
    return await ctx.db
      .query("emergencyAlerts")
      .withIndex("by_isActive_and_triggeredAt", (q) => q.eq("isActive", true))
      .order("desc")
      .take(limit);
  }
  const [inRegion, unassigned] = await Promise.all([
    ctx.db
      .query("emergencyAlerts")
      .withIndex("by_region_and_isActive_and_triggeredAt", (q) =>
        q.eq("region", region).eq("isActive", true),
      )
      .order("desc")
      .take(limit),
    ctx.db
      .query("emergencyAlerts")
      .withIndex("by_region_and_isActive_and_triggeredAt", (q) =>
        q.eq("region", undefined).eq("isActive", true),
      )
      .order("desc")
      .take(limit),
  ]);
  return [...inRegion, ...unassigned]
    .sort((a, b) => b.triggeredAt - a.triggeredAt)
    .slice(0, limit);
}

export const activeForAdmin = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);

    if (adminRegionScope(admin) === undefined) {
      return await ctx.db
        .query("emergencyAlerts")
        .withIndex("by_isActive_and_triggeredAt", (q) =>
          q.eq("isActive", true),
        )
        .order("desc")
        .paginate(args.paginationOpts);
    }

    // Active alerts are a small set, so regional admins get one bounded page.
    const limit = Math.min(Math.max(args.paginationOpts.numItems, 1), 200);
    const page = await activeAlertsForAdmin(ctx, admin, limit);
    return { page, isDone: true, continueCursor: "" };
  },
});

/** The signed-in user's most recent still-active alert, if any. */
export const myActive = query({
  args: {},
  handler: async (ctx) => {
    // Mounted app-wide (SOS banner/tracker), including before sign-in or
    // before ProfileSync creates the profile, so don't throw here.
    const user = await getCurrentUser(ctx);
    if (user === null || !user.isActive) {
      return null;
    }
    const latest = await ctx.db
      .query("emergencyAlerts")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(5);
    return latest.find((alert) => alert.isActive) ?? null;
  },
});

const locationPoint = v.object({
  latitude: v.number(),
  longitude: v.number(),
  accuracy: v.optional(v.number()),
  speed: v.optional(v.number()),
  heading: v.optional(v.number()),
  recordedAt: v.number(),
});

const MAX_POINTS_PER_CALL = 50;
// Fixes worse than this are kept in the trail but don't move the live pin.
const MAX_PIN_ACCURACY_METERS = 200;

/**
 * Live-tracking upload from the phone that raised the alert. Accepts a batch
 * because background location delivers several fixes at once. Returns
 * `{ tracking: false }` once the alert is closed so the phone stops sending.
 */
export const appendLocations = mutation({
  args: {
    alertId: v.id("emergencyAlerts"),
    points: v.array(locationPoint),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const alert = await ctx.db.get(args.alertId);
    if (alert === null) {
      return { tracking: false };
    }
    assertOwns(user, alert.userId);
    if (!alert.isActive) {
      return { tracking: false };
    }

    const now = Date.now();
    const points = args.points
      .filter(isValidLatLng)
      .map((point) => ({
        ...point,
        // Never trust a phone clock that is ahead of the server.
        recordedAt: Math.min(point.recordedAt, now),
      }))
      .sort((a, b) => a.recordedAt - b.recordedAt)
      .slice(-MAX_POINTS_PER_CALL);

    for (const point of points) {
      await ctx.db.insert("emergencyLocationPoints", {
        alertId: alert._id,
        userId: user._id,
        ...point,
      });
    }

    const latest = [...points]
      .reverse()
      .find(
        (point) =>
          point.accuracy === undefined ||
          point.accuracy <= MAX_PIN_ACCURACY_METERS,
      );
    if (
      latest !== undefined &&
      latest.recordedAt > (alert.lastLocationAt ?? 0)
    ) {
      await ctx.db.patch(alert._id, {
        latitude: latest.latitude,
        longitude: latest.longitude,
        locationAccuracy: latest.accuracy,
        lastLocationAt: latest.recordedAt,
        updatedAt: now,
      });
    }

    return { tracking: true };
  },
});

/** Most recent trail points for one alert, oldest first. */
export const trail = query({
  args: {
    alertId: v.id("emergencyAlerts"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const alert = await ctx.db.get(args.alertId);
    if (alert === null) {
      return [];
    }
    if (user.role === "user") {
      assertOwns(user, alert.userId);
    } else {
      assertAdminCanAccessRegion(user, alert.region);
    }
    const limit = Math.min(Math.max(args.limit ?? 200, 1), 1000);
    const points = await ctx.db
      .query("emergencyLocationPoints")
      .withIndex("by_alertId_and_recordedAt", (q) =>
        q.eq("alertId", args.alertId),
      )
      .order("desc")
      .take(limit);
    return points.reverse();
  },
});

/** Recent trails for every active alert the admin can see (for the live map). */
export const trailsForAdmin = query({
  args: {
    pointsPerAlert: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const alerts = await activeAlertsForAdmin(ctx, admin, 24);
    const perAlert = Math.min(Math.max(args.pointsPerAlert ?? 120, 1), 500);
    return await Promise.all(
      alerts.map(async (alert) => {
        const points = await ctx.db
          .query("emergencyLocationPoints")
          .withIndex("by_alertId_and_recordedAt", (q) =>
            q.eq("alertId", alert._id),
          )
          .order("desc")
          .take(perAlert);
        return {
          alertId: alert._id,
          points: points.reverse().map((point) => ({
            latitude: point.latitude,
            longitude: point.longitude,
            recordedAt: point.recordedAt,
          })),
        };
      }),
    );
  },
});

export const updateStatus = mutation({
  args: {
    alertId: v.id("emergencyAlerts"),
    status,
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const existing = await ctx.db.get(args.alertId);
    if (existing === null) {
      throw new Error("Emergency alert not found");
    }
    assertAdminCanAccessRegion(admin, existing.region);

    const isResolved =
      args.status === "resolved" || args.status === "false_alarm";
    await ctx.db.patch(args.alertId, {
      status: args.status,
      isActive: !isResolved,
      resolvedAt: isResolved ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
    await notifyUser(ctx, existing.userId, {
      type: "emergency_acknowledged",
      title: "Emergency alert updated",
      message: `Your emergency alert is now ${args.status.replace(/_/g, " ")}.`,
      relatedEntityId: args.alertId,
      relatedEntityType: "emergencyAlerts",
      actionUrl: "/emergency",
    });
    return await ctx.db.get(args.alertId);
  },
});

/**
 * The person who raised the alert marks themselves safe. This closes the
 * alert, which also stops live location sharing on their phone.
 */
export const markSafe = mutation({
  args: {
    alertId: v.id("emergencyAlerts"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const alert = await ctx.db.get(args.alertId);
    if (alert === null) {
      throw new Error("Emergency alert not found");
    }
    assertOwns(user, alert.userId);
    if (!alert.isActive) {
      return alert;
    }
    const now = Date.now();
    await ctx.db.patch(alert._id, {
      status: "resolved",
      isActive: false,
      resolvedAt: now,
      updatedAt: now,
    });
    await notifyAdmins(ctx, {
      type: "emergency_marked_safe",
      title: "User marked themselves safe",
      message: `${user.fullName} marked their ${alert.type.replace(/_/g, " ")} alert as safe.`,
      relatedEntityId: alert._id,
      relatedEntityType: "emergencyAlerts",
      actionUrl: "/dashboard/emergency",
      region: alert.region,
    });
    return await ctx.db.get(alert._id);
  },
});

/**
 * Everything a responder needs for one SOS: who raised it, how to reach
 * them and their emergency contacts, and the recent live trail.
 */
export const getForAdmin = query({
  args: {
    alertId: v.id("emergencyAlerts"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const alert = await ctx.db.get(args.alertId);
    if (alert === null) {
      return null;
    }
    assertAdminCanAccessRegion(admin, alert.region);

    const [person, contacts, recentPoints] = await Promise.all([
      ctx.db.get(alert.userId),
      ctx.db
        .query("emergencyContacts")
        .withIndex("by_userId_and_isActive", (q) =>
          q.eq("userId", alert.userId).eq("isActive", true),
        )
        .take(5),
      ctx.db
        .query("emergencyLocationPoints")
        .withIndex("by_alertId_and_recordedAt", (q) =>
          q.eq("alertId", alert._id),
        )
        .order("desc")
        .take(300),
    ]);

    return {
      alert,
      person:
        person === null
          ? null
          : {
              fullName: person.fullName,
              phoneNumber: person.phoneNumber,
              email: person.email,
            },
      contacts: contacts
        .sort((a, b) => a.priority - b.priority)
        .map((contact) => ({
          name: contact.name,
          phoneNumber: contact.phoneNumber,
          relationship: contact.relationship,
        })),
      trail: recentPoints.reverse().map((point) => ({
        latitude: point.latitude,
        longitude: point.longitude,
        accuracy: point.accuracy,
        recordedAt: point.recordedAt,
      })),
    };
  },
});

export const updateLocation = mutation({
  args: {
    alertId: v.id("emergencyAlerts"),
    latitude: v.number(),
    longitude: v.number(),
    locationDescription: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const alert = await ctx.db.get(args.alertId);

    if (alert === null || alert.userId !== user._id) {
      throw new Error("Emergency alert not found");
    }

    if (!alert.isActive) {
      return alert;
    }
    if (!isValidLatLng(args)) {
      throw new Error("Invalid coordinates");
    }

    // Record it in the live trail too, so responders see this update the same
    // way as continuous tracking points (appendLocations).
    const now = Date.now();
    await ctx.db.insert("emergencyLocationPoints", {
      alertId: alert._id,
      userId: user._id,
      latitude: args.latitude,
      longitude: args.longitude,
      recordedAt: now,
    });
    await ctx.db.patch(args.alertId, {
      latitude: args.latitude,
      longitude: args.longitude,
      // Keep the existing landmark text unless a new one was sent.
      ...(args.locationDescription !== undefined
        ? { locationDescription: args.locationDescription }
        : {}),
      lastLocationAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(args.alertId);
  },
});
