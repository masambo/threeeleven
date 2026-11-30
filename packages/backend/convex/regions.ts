import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireSuperAdmin } from "./auth";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("regions").withIndex("by_name").take(100);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    centerLatitude: v.optional(v.number()),
    centerLongitude: v.optional(v.number()),
    metadata: v.optional(v.record(v.string(), v.any())),
  },
  handler: async (ctx, args) => {
    const admin = await requireSuperAdmin(ctx);
    const name = args.name.trim();
    if (name.length === 0) {
      throw new Error("Region name is required");
    }
    const existing = await ctx.db.query("regions").withIndex("by_name").take(100);
    if (existing.some((region) => region.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`A region called "${name}" already exists`);
    }
    for (const [label, value, limit] of [
      ["latitude", args.centerLatitude, 90],
      ["longitude", args.centerLongitude, 180],
    ] as const) {
      if (value !== undefined && (!Number.isFinite(value) || Math.abs(value) > limit)) {
        throw new Error(`Center ${label} is out of range`);
      }
    }
    return await ctx.db.insert("regions", {
      name,
      description: args.description,
      centerLatitude: args.centerLatitude,
      centerLongitude: args.centerLongitude,
      metadata: args.metadata,
      createdByUserId: admin._id,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Maps free-text region input (forms, the phone's geocoder: "Khomas Region",
 * "khomas") onto the configured region's exact name, so region-scoped
 * queries match. Unknown names are returned trimmed, minus a trailing
 * "Region".
 */
export async function canonicalRegion(
  ctx: QueryCtx,
  raw: string | undefined,
): Promise<string | undefined> {
  if (raw === undefined) {
    return undefined;
  }
  const cleaned = raw.trim().replace(/\s+region$/i, "").trim();
  if (cleaned.length === 0) {
    return undefined;
  }
  const regions = await ctx.db.query("regions").withIndex("by_name").take(100);
  const match = regions.find(
    (region) =>
      region.name.trim().replace(/\s+region$/i, "").toLowerCase() ===
      cleaned.toLowerCase(),
  );
  return match?.name ?? cleaned;
}
