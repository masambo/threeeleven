import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

type NotificationInput = {
  type: string;
  title: string;
  message: string;
  relatedEntityId?: string;
  relatedEntityType?: string;
  actionUrl?: string;
};

async function insertNotification(
  ctx: MutationCtx,
  userId: Id<"users">,
  input: NotificationInput,
) {
  await ctx.db.insert("notifications", {
    userId,
    type: input.type,
    title: input.title,
    message: input.message,
    isRead: false,
    relatedEntityId: input.relatedEntityId,
    relatedEntityType: input.relatedEntityType,
    actionUrl: input.actionUrl,
  });
}

export async function notifyUser(
  ctx: MutationCtx,
  userId: Id<"users">,
  input: NotificationInput,
) {
  await insertNotification(ctx, userId, input);
}

export async function notifyAdmins(
  ctx: MutationCtx,
  input: NotificationInput & { region?: string },
) {
  const adminUsers =
    input.region !== undefined
      ? await ctx.db
          .query("users")
          .withIndex("by_region_and_role", (q) =>
            q.eq("region", input.region).eq("role", "admin"),
          )
          .take(50)
      : await ctx.db
          .query("users")
          .withIndex("by_role", (q) => q.eq("role", "admin"))
          .take(50);

  const superAdmins = await ctx.db
    .query("users")
    .withIndex("by_role", (q) => q.eq("role", "super_admin"))
    .take(25);

  const recipients = new Map<Id<"users">, true>();
  for (const admin of [...adminUsers, ...superAdmins]) {
    if (admin.isActive) {
      recipients.set(admin._id, true);
    }
  }

  for (const userId of recipients.keys()) {
    await insertNotification(ctx, userId, input);
  }
}

/**
 * Notifies every active user (in `region`, if given). The work is done in
 * batches by a scheduled job so it is not capped by one transaction's limits.
 */
export async function notifyActiveUsers(
  ctx: MutationCtx,
  input: NotificationInput & { region?: string },
) {
  await ctx.scheduler.runAfter(0, internal.notifications.fanOutToActiveUsers, {
    type: input.type,
    title: input.title,
    message: input.message,
    region: input.region,
    relatedEntityId: input.relatedEntityId,
    relatedEntityType: input.relatedEntityType,
    actionUrl: input.actionUrl,
    cursor: null,
  });
}
