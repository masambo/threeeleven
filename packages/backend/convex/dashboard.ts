import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { adminRegionScope, requireAdmin } from "./auth";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ROWS = 2000;

/**
 * Per-day counts for the overview sparklines (oldest day first), limited to
 * the admin's region. Each series reads at most 2000 recent rows.
 */
export const dailyTrends = query({
  args: {
    days: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    const days = Math.min(Math.max(Math.round(args.days ?? 10), 2), 30);
    const now = Date.now();
    const startOfToday = now - (now % DAY_MS);
    const since = startOfToday - (days - 1) * DAY_MS;

    const bucket = (timestamps: number[]) => {
      const counts = new Array<number>(days).fill(0);
      for (const timestamp of timestamps) {
        const index = Math.floor((timestamp - since) / DAY_MS);
        if (index >= 0 && index < days) counts[index] += 1;
      }
      return counts;
    };
    const inScope = (recordRegion: string | undefined, allowUnassigned: boolean) =>
      region === undefined ||
      recordRegion === region ||
      (allowUnassigned && recordRegion === undefined);

    const [emergencies, reports, alerts] = await Promise.all([
      ctx.db
        .query("emergencyAlerts")
        .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
        .take(MAX_ROWS),
      ctx.db
        .query("crimeReports")
        .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
        .take(MAX_ROWS),
      ctx.db
        .query("safetyAlerts")
        .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
        .take(MAX_ROWS),
    ]);

    const created = <T extends { _creationTime: number }>(rows: T[]) =>
      rows.map((row) => row._creationTime);

    return {
      days,
      emergencies: bucket(
        created(
          emergencies.filter((row: Doc<"emergencyAlerts">) => inScope(row.region, true)),
        ),
      ),
      reports: bucket(
        created(reports.filter((row: Doc<"crimeReports">) => inScope(row.region, false))),
      ),
      safetyAlerts: bucket(
        created(alerts.filter((row: Doc<"safetyAlerts">) => inScope(row.region, false))),
      ),
    };
  },
});
