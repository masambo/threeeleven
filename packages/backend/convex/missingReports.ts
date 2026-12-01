import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  adminRegionScope,
  assertAdminCanAccessRegion,
  requireAdmin,
  getActiveUser,
  requireUser,
} from "./auth";
import { imageUrls } from "./crimeReports";
import { notifyAdmins, notifyUser } from "./notificationHelpers";

const reportType = v.union(
  v.literal("missing_person"),
  v.literal("lost_item"),
  v.literal("stolen_item"),
  v.literal("found_person"),
);

const status = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
);

export const create = mutation({
  args: {
    reportType,
    title: v.string(),
    description: v.string(),
    personName: v.optional(v.string()),
    age: v.optional(v.number()),
    lastSeenLocation: v.optional(v.string()),
    lastSeenAt: v.optional(v.number()),
    itemName: v.optional(v.string()),
    itemCategory: v.optional(v.string()),
    serialNumber: v.optional(v.string()),
    contactPhone: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    photoImageIds: v.optional(v.array(v.id("_storage"))),
    photoUrls: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const photoImageIds = args.photoImageIds ?? [];
    const photoUrls =
      args.photoUrls ??
      (
        await Promise.all(
          photoImageIds.map(async (photoImageId) => await ctx.storage.getUrl(photoImageId)),
        )
      ).filter((url): url is string => url !== null);

    const reportId = await ctx.db.insert("missingReports", {
      userId: user._id,
      reportType: args.reportType,
      title: args.title,
      description: args.description,
      personName: args.personName,
      age: args.age,
      lastSeenLocation: args.lastSeenLocation,
      lastSeenAt: args.lastSeenAt,
      itemName: args.itemName,
      itemCategory: args.itemCategory,
      serialNumber: args.serialNumber,
      contactPhone: args.contactPhone,
      contactEmail: args.contactEmail,
      photoImageIds,
      photoUrls,
      region: user.region,
      status: "pending",
      updatedAt: Date.now(),
    });

    await notifyAdmins(ctx, {
      type: "missing_report_submitted",
      title: "Missing report awaiting review",
      message: `${args.title} was submitted for admin review.`,
      relatedEntityId: reportId,
      relatedEntityType: "missingReports",
      actionUrl: "/dashboard/missing",
      region: user.region,
    });

    return reportId;
  },
});

export const mine = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await getActiveUser(ctx);
    if (user === null) {
      return { page: [], isDone: true, continueCursor: "" };
    }
    return await ctx.db
      .query("missingReports")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const publicApproved = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("missingReports")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const listForAdmin = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(status),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    const reportStatus = args.status;

    if (region === undefined) {
      if (reportStatus !== undefined) {
        return await ctx.db
          .query("missingReports")
          .withIndex("by_status", (q) => q.eq("status", reportStatus))
          .order("desc")
          .paginate(args.paginationOpts);
      }
      return await ctx.db
        .query("missingReports")
        .order("desc")
        .paginate(args.paginationOpts);
    }

    // Regional admins: their region plus reports from users with no region
    // set, so nothing goes unreviewed. Returned as one bounded page.
    const limit = Math.min(Math.max(args.paginationOpts.numItems, 1), 200);
    const fetchFor = async (
      reportRegion: string | undefined,
    ): Promise<Array<Doc<"missingReports">>> =>
      await ctx.db
        .query("missingReports")
        .withIndex("by_region_and_status", (q) =>
          reportStatus !== undefined
            ? q.eq("region", reportRegion).eq("status", reportStatus)
            : q.eq("region", reportRegion),
        )
        .order("desc")
        .take(limit);
    const [inRegion, unassigned] = await Promise.all([
      fetchFor(region),
      fetchFor(undefined),
    ]);
    const page = [...inRegion, ...unassigned]
      .sort((a, b) => b._creationTime - a._creationTime)
      .slice(0, limit);
    return { page, isDone: true, continueCursor: "" };
  },
});

const COUNT_CAP = 1000;

/** Per-status totals in the admin's scope (each capped at 1000). */
export const counts = query({
  args: {},
  handler: async (ctx) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    const countStatus = async (
      reportStatus: Doc<"missingReports">["status"],
    ) => {
      if (region === undefined) {
        return (
          await ctx.db
            .query("missingReports")
            .withIndex("by_status", (q) => q.eq("status", reportStatus))
            .take(COUNT_CAP)
        ).length;
      }
      const [inRegion, unassigned] = await Promise.all(
        [region, undefined].map(
          async (reportRegion) =>
            await ctx.db
              .query("missingReports")
              .withIndex("by_region_and_status", (q) =>
                q.eq("region", reportRegion).eq("status", reportStatus),
              )
              .take(COUNT_CAP),
        ),
      );
      return Math.min(inRegion.length + unassigned.length, COUNT_CAP);
    };
    const [pending, approved, rejected] = await Promise.all([
      countStatus("pending"),
      countStatus("approved"),
      countStatus("rejected"),
    ]);
    return { pending, approved, rejected };
  },
});

export const review = mutation({
  args: {
    reportId: v.id("missingReports"),
    status,
    adminNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const existing = await ctx.db.get(args.reportId);
    if (existing === null) {
      throw new Error("Report not found");
    }
    assertAdminCanAccessRegion(admin, existing.region);
    await ctx.db.patch(args.reportId, {
      status: args.status,
      adminNotes: args.adminNotes,
      approvedByUserId: args.status === "approved" ? admin._id : undefined,
      publishedAt: args.status === "approved" ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
    const report = await ctx.db.get(args.reportId);
    if (report !== null) {
      await notifyUser(ctx, report.userId, {
        type: "missing_update",
        title: "Missing report reviewed",
        message: `Your report "${report.title}" was ${args.status}.`,
        relatedEntityId: args.reportId,
        relatedEntityType: "missingReports",
        actionUrl: "/missing",
      });
    }
    return report;
  },
});

/** Full report with reporter contact and photos, in the admin's scope. */
export const getForAdmin = query({
  args: {
    reportId: v.id("missingReports"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const report = await ctx.db.get(args.reportId);
    if (report === null) {
      return null;
    }
    assertAdminCanAccessRegion(admin, report.region);
    const reporter = await ctx.db.get(report.userId);
    return {
      report,
      reporter:
        reporter === null
          ? null
          : {
              fullName: reporter.fullName,
              phoneNumber: reporter.phoneNumber,
              email: reporter.email,
            },
      photos: await imageUrls(ctx, report.photoImageIds, report.photoUrls),
    };
  },
});
