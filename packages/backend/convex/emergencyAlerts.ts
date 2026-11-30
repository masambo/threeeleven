import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  adminRegionScope,
  assertAdminCanAccessRegion,
  requireAdmin,
  requireUser,
} from "./auth";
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
    locationDescription: v.optional(v.string()),
    notifiedContacts: v.optional(v.array(v.string())),
    notifiedServices: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const now = Date.now();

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
      notifiedContacts: args.notifiedContacts ?? [],
      notifiedServices: args.notifiedServices ?? [],
      region: user.region,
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

export const activeForAdmin = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);

    if (region === undefined) {
      return await ctx.db
        .query("emergencyAlerts")
        .withIndex("by_isActive_and_triggeredAt", (q) =>
          q.eq("isActive", true),
        )
        .order("desc")
        .paginate(args.paginationOpts);
    }

    // Regional admins see active alerts in their region plus alerts from users
    // with no region set (so those are never missed). Active alerts are a
    // small set, so this returns a single bounded page.
    const limit = Math.min(Math.max(args.paginationOpts.numItems, 1), 200);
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
    const page = [...inRegion, ...unassigned]
      .sort((a, b) => b.triggeredAt - a.triggeredAt)
      .slice(0, limit);

    return { page, isDone: true, continueCursor: "" };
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
