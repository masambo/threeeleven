import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import {
  adminRegionScope,
  assertAdminCanAccessRegion,
  assertOwns,
  requireAdmin,
  getActiveUser,
  requireUser,
} from "./auth";
import { notifyAdmins, notifyUser } from "./notificationHelpers";
import { canonicalRegion } from "./regions";

const status = v.union(
  v.literal("pending"),
  v.literal("investigating"),
  v.literal("resolved"),
  v.literal("closed"),
);

export const create = mutation({
  args: {
    crimeType: v.string(),
    title: v.string(),
    description: v.string(),
    region: v.string(),
    city: v.string(),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    locationDescription: v.optional(v.string()),
    incidentAt: v.number(),
    severity: v.string(),
    evidenceImageIds: v.optional(v.array(v.id("_storage"))),
    evidenceUrls: v.optional(v.array(v.string())),
    isAnonymous: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    const region = (await canonicalRegion(ctx, args.region)) ?? args.region;

    const reportId = await ctx.db.insert("crimeReports", {
      userId: user._id,
      crimeType: args.crimeType,
      title: args.title,
      description: args.description,
      region,
      city: args.city,
      latitude: args.latitude,
      longitude: args.longitude,
      locationDescription: args.locationDescription,
      incidentAt: args.incidentAt,
      severity: args.severity,
      status: "pending",
      evidenceImageIds: args.evidenceImageIds ?? [],
      evidenceUrls: args.evidenceUrls ?? [],
      isAnonymous: args.isAnonymous ?? false,
      updatedAt: now,
    });

    await notifyAdmins(ctx, {
      type: "crime_report_submitted",
      title: "New crime report",
      message: `${args.title} was submitted in ${args.city}, ${region}.`,
      region,
      relatedEntityId: reportId,
      relatedEntityType: "crimeReports",
      actionUrl: "/dashboard/reports",
    });

    if (args.latitude !== undefined && args.longitude !== undefined) {
      await ctx.scheduler.runAfter(0, internal.proximityAlerts.notifyNearbyUsers, {
        crimeReportId: reportId,
      });
    }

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
      .query("crimeReports")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const getMine = query({
  args: {
    reportId: v.id("crimeReports"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const report = await ctx.db.get(args.reportId);
    if (report === null) {
      return null;
    }
    assertOwns(user, report.userId);
    return report;
  },
});

/**
 * Admin-facing view of a report. For anonymous reports the reporter's id is
 * removed so the console never learns who filed it.
 */
export type AdminCrimeReport = Omit<Doc<"crimeReports">, "userId"> & {
  userId?: Id<"users">;
};

function redactForAdmin(report: Doc<"crimeReports">): AdminCrimeReport {
  if (!report.isAnonymous) {
    return report;
  }
  const { userId: _userId, ...rest } = report;
  return rest;
}

export const listForAdmin = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(status),
    region: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    // Regional admins only ever see their own region, whatever they ask for.
    const region = adminRegionScope(admin) ?? args.region;
    const reportStatus = args.status;

    let result;
    if (region !== undefined && reportStatus !== undefined) {
      result = await ctx.db
        .query("crimeReports")
        .withIndex("by_region_and_status", (q) =>
          q.eq("region", region).eq("status", reportStatus),
        )
        .order("desc")
        .paginate(args.paginationOpts);
    } else if (region !== undefined) {
      result = await ctx.db
        .query("crimeReports")
        .withIndex("by_region_and_status", (q) => q.eq("region", region))
        .order("desc")
        .paginate(args.paginationOpts);
    } else if (reportStatus !== undefined) {
      result = await ctx.db
        .query("crimeReports")
        .withIndex("by_status", (q) => q.eq("status", reportStatus))
        .order("desc")
        .paginate(args.paginationOpts);
    } else {
      result = await ctx.db
        .query("crimeReports")
        .withIndex("by_status")
        .order("desc")
        .paginate(args.paginationOpts);
    }

    return { ...result, page: result.page.map(redactForAdmin) };
  },
});

export const updateStatus = mutation({
  args: {
    reportId: v.id("crimeReports"),
    status,
    assignedOfficerId: v.optional(v.id("users")),
    resolutionNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const report = await ctx.db.get(args.reportId);
    if (report === null) {
      throw new Error("Report not found");
    }
    assertAdminCanAccessRegion(admin, report.region);
    if (args.assignedOfficerId !== undefined) {
      const officer = await ctx.db.get(args.assignedOfficerId);
      if (
        officer === null ||
        !officer.isActive ||
        (officer.role !== "admin" && officer.role !== "super_admin") ||
        (officer.role === "admin" && officer.region !== report.region)
      ) {
        throw new Error("Reports can only be assigned to an active admin in the report's region");
      }
    }

    // Leave the officer and notes alone unless new values were sent.
    const patch: Partial<Doc<"crimeReports">> = {
      status: args.status,
      updatedAt: Date.now(),
    };
    if (args.assignedOfficerId !== undefined) {
      patch.assignedOfficerId = args.assignedOfficerId;
    }
    if (args.resolutionNotes !== undefined) {
      patch.resolutionNotes = args.resolutionNotes;
    }
    await ctx.db.patch(args.reportId, patch);

    await notifyUser(ctx, report.userId, {
      type: "report_status_change",
      title: "Crime report updated",
      message: `Your report "${report.title}" is now ${args.status}.`,
      relatedEntityId: args.reportId,
      relatedEntityType: "crimeReports",
      actionUrl: "/reports",
    });

    const updated = await ctx.db.get(args.reportId);
    return updated === null ? null : redactForAdmin(updated);
  },
});

const COUNT_CAP = 1000;
const STATUSES = ["pending", "investigating", "resolved", "closed"] as const;

/**
 * Per-status totals for the admin's scope (each capped at 1000), plus how
 * many open reports are critical. Used for page metrics so they don't depend
 * on how many rows the table has loaded.
 */
export const counts = query({
  args: {},
  handler: async (ctx) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    const byStatus = await Promise.all(
      STATUSES.map(async (reportStatus) =>
        region !== undefined
          ? await ctx.db
              .query("crimeReports")
              .withIndex("by_region_and_status", (q) =>
                q.eq("region", region).eq("status", reportStatus),
              )
              .take(COUNT_CAP)
          : await ctx.db
              .query("crimeReports")
              .withIndex("by_status", (q) => q.eq("status", reportStatus))
              .take(COUNT_CAP),
      ),
    );
    const [pending, investigating, resolved, closed] = byStatus;
    return {
      pending: pending.length,
      investigating: investigating.length,
      resolved: resolved.length,
      closed: closed.length,
      criticalOpen: [...pending, ...investigating].filter(
        (report) => report.severity.toLowerCase() === "critical",
      ).length,
      capped: byStatus.some((reports) => reports.length === COUNT_CAP),
    };
  },
});

/** Resolves stored image ids to URLs and merges them with saved URLs. */
export async function imageUrls(
  ctx: QueryCtx,
  storageIds: Array<Id<"_storage">>,
  savedUrls: string[],
): Promise<string[]> {
  const resolved = await Promise.all(
    storageIds.map(async (storageId) => await ctx.storage.getUrl(storageId)),
  );
  return [
    ...new Set([
      ...savedUrls,
      ...resolved.filter((url): url is string => url !== null),
    ]),
  ];
}

/** Everything the report detail panel needs, in the admin's scope. */
export const getForAdmin = query({
  args: {
    reportId: v.id("crimeReports"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const report = await ctx.db.get(args.reportId);
    if (report === null) {
      return null;
    }
    assertAdminCanAccessRegion(admin, report.region);

    const reporter = report.isAnonymous ? null : await ctx.db.get(report.userId);
    const officer =
      report.assignedOfficerId !== undefined
        ? await ctx.db.get(report.assignedOfficerId)
        : null;

    return {
      report: redactForAdmin(report),
      reporter:
        reporter === null
          ? null
          : {
              fullName: reporter.fullName,
              phoneNumber: reporter.phoneNumber,
              email: reporter.email,
            },
      officer:
        officer === null ? null : { _id: officer._id, fullName: officer.fullName },
      evidence: await imageUrls(ctx, report.evidenceImageIds, report.evidenceUrls),
    };
  },
});
