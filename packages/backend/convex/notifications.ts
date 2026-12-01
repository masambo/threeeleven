import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { assertOwns, requireAdmin, getActiveUser, requireUser } from "./auth";

export const mine = query({
  args: {
    paginationOpts: paginationOptsValidator,
    unreadOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await getActiveUser(ctx);
    if (user === null) {
      return { page: [], isDone: true, continueCursor: "" };
    }
    if (args.unreadOnly === true) {
      return await ctx.db
        .query("notifications")
        .withIndex("by_userId_and_isRead", (q) =>
          q.eq("userId", user._id).eq("isRead", false),
        )
        .paginate(args.paginationOpts);
    }

    return await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const createForUser = mutation({
  args: {
    userId: v.id("users"),
    type: v.string(),
    title: v.string(),
    message: v.string(),
    relatedEntityId: v.optional(v.string()),
    relatedEntityType: v.optional(v.string()),
    metadata: v.optional(v.record(v.string(), v.any())),
    actionUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.insert("notifications", {
      userId: args.userId,
      type: args.type,
      title: args.title,
      message: args.message,
      isRead: false,
      relatedEntityId: args.relatedEntityId,
      relatedEntityType: args.relatedEntityType,
      metadata: args.metadata,
      actionUrl: args.actionUrl,
    });
  },
});

export const markRead = mutation({
  args: {
    notificationId: v.id("notifications"),
    isRead: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const notification = await ctx.db.get(args.notificationId);
    if (notification === null) {
      return null;
    }
    assertOwns(user, notification.userId);
    await ctx.db.patch(args.notificationId, {
      isRead: args.isRead ?? true,
    });
    return await ctx.db.get(args.notificationId);
  },
});

const FAN_OUT_BATCH_SIZE = 200;

/**
 * Sends a notification to every active user (optionally only those in one
 * region), one batch per run, rescheduling itself until all users are covered.
 * Scheduled by `notifyActiveUsers` in notificationHelpers.ts.
 */
export const fanOutToActiveUsers = internalMutation({
  args: {
    type: v.string(),
    title: v.string(),
    message: v.string(),
    region: v.optional(v.string()),
    relatedEntityId: v.optional(v.string()),
    relatedEntityType: v.optional(v.string()),
    actionUrl: v.optional(v.string()),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const { cursor, region, ...input } = args;
    const paginationOpts = { cursor, numItems: FAN_OUT_BATCH_SIZE };
    const result =
      region !== undefined
        ? await ctx.db
            .query("users")
            .withIndex("by_region_and_role", (q) => q.eq("region", region))
            .paginate(paginationOpts)
        : await ctx.db
            .query("users")
            .withIndex("by_isActive", (q) => q.eq("isActive", true))
            .paginate(paginationOpts);

    for (const user of result.page) {
      if (!user.isActive) {
        continue;
      }
      await ctx.db.insert("notifications", {
        userId: user._id,
        type: input.type,
        title: input.title,
        message: input.message,
        isRead: false,
        relatedEntityId: input.relatedEntityId,
        relatedEntityType: input.relatedEntityType,
        actionUrl: input.actionUrl,
      });
    }

    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.notifications.fanOutToActiveUsers, {
        ...args,
        cursor: result.continueCursor,
      });
    }
    return null;
  },
});

/** Unread count for the bell badge (capped at 100). */
export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await getActiveUser(ctx);
    if (user === null) {
      return 0;
    }
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_isRead", (q) =>
        q.eq("userId", user._id).eq("isRead", false),
      )
      .take(100);
    return unread.length;
  },
});

/** Marks up to 200 unread notifications as read; returns how many changed. */
export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_isRead", (q) =>
        q.eq("userId", user._id).eq("isRead", false),
      )
      .take(200);
    for (const notification of unread) {
      await ctx.db.patch(notification._id, { isRead: true });
    }
    return unread.length;
  },
});
