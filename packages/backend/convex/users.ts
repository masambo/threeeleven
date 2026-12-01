import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";
import { canonicalRegion } from "./regions";
import {
  adminRegionScope,
  clerkUserIdFromIdentity,
  getCurrentUser,
  requireAdmin,
  requireIdentity,
  requireSuperAdmin,
  requireUser,
} from "./auth";

const idType = v.union(v.literal("namibianId"), v.literal("passport"));
const role = v.union(
  v.literal("user"),
  v.literal("admin"),
  v.literal("super_admin"),
);

export const me = query({
  args: {},
  handler: async (ctx) => {
    return await requireUser(ctx);
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    return await getCurrentUser(ctx);
  },
});

export const syncProfile = mutation({
  args: {
    fullName: v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    region: v.optional(v.string()),
    idNumber: v.optional(v.string()),
    idType: v.optional(idType),
    profileImageId: v.optional(v.id("_storage")),
    profileImageUrl: v.optional(v.string()),
    appType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    const now = Date.now();
    const email = identity.email ?? "";
    const fullName = args.fullName ?? identity.name ?? email;

    if (existing !== null) {
      // Only overwrite fields the caller actually sent: patching a field with
      // `undefined` deletes it, and the apps call this with just `appType` on
      // every sign-in.
      const patch: Partial<Doc<"users">> = {
        email: email || existing.email,
        fullName: args.fullName ?? identity.name ?? existing.fullName,
        lastLoginAt: now,
        updatedAt: now,
      };
      if (args.phoneNumber !== undefined) patch.phoneNumber = args.phoneNumber;
      if (args.idNumber !== undefined) patch.idNumber = args.idNumber;
      if (args.idType !== undefined) patch.idType = args.idType;
      if (args.profileImageId !== undefined) {
        patch.profileImageId = args.profileImageId;
      }
      if (args.profileImageUrl !== undefined) {
        patch.profileImageUrl = args.profileImageUrl;
      }
      if (args.appType !== undefined) patch.appType = args.appType;
      // An admin's region defines what data they can see and act on, so only
      // a super admin may change it (via `updateRole`).
      if (args.region !== undefined && existing.role === "user") {
        patch.region = await canonicalRegion(ctx, args.region);
      }

      await ctx.db.patch(existing._id, patch);
      return await ctx.db.get(existing._id);
    }

    const userId = await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      clerkUserId: clerkUserIdFromIdentity(identity),
      email,
      fullName,
      phoneNumber: args.phoneNumber,
      region: await canonicalRegion(ctx, args.region),
      idNumber: args.idNumber,
      idType: args.idType,
      isVerified: false,
      profileImageId: args.profileImageId,
      profileImageUrl: args.profileImageUrl,
      role: "user",
      appType: args.appType,
      isActive: true,
      lastLoginAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(userId);
  },
});

/** Emails allowed to self-promote, from the Convex env var (comma-separated). */
function bootstrapEmails(): Set<string> {
  const raw: string = process.env.SUPER_ADMIN_BOOTSTRAP_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((email: string) => email.trim().toLowerCase())
      .filter((email: string) => email.length > 0),
  );
}

/**
 * Promotes the signed-in user to super admin only if their verified email
 * is listed in SUPER_ADMIN_BOOTSTRAP_EMAILS (set with `npx convex env set`).
 * Without the list nobody can self-promote, so signing in first after a
 * fresh deploy no longer grants control of the platform.
 */
export const bootstrapFirstSuperAdmin = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const user = await requireUser(ctx);
    if (user.role === "super_admin") {
      return user;
    }

    const allowed = bootstrapEmails();
    if (allowed.size === 0) {
      throw new Error(
        "Super-admin bootstrap is disabled: set SUPER_ADMIN_BOOTSTRAP_EMAILS on the Convex deployment",
      );
    }
    const email = (identity.email ?? "").trim().toLowerCase();
    if (email.length === 0 || !allowed.has(email)) {
      throw new Error("Unauthorized");
    }
    if (identity.emailVerified === false) {
      throw new Error("Verify your email address before claiming super-admin access");
    }

    await ctx.db.patch(user._id, {
      role: "super_admin",
      isActive: true,
      isVerified: true,
      updatedAt: Date.now(),
    });
    return await ctx.db.get(user._id);
  },
});

export const listForAdmin = query({
  args: {
    role: v.optional(role),
    region: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const limit = args.limit ?? 50;
    const userRole = args.role;
    const region =
      admin.role === "admin"
        ? (admin.region ?? undefined)
        : args.region;

    if (admin.role === "admin" && region === undefined) {
      throw new Error("Admin account has no assigned region");
    }

    if (region !== undefined && userRole !== undefined) {
      return await ctx.db
        .query("users")
        .withIndex("by_region_and_role", (q) =>
          q.eq("region", region).eq("role", userRole),
        )
        .take(limit);
    }

    if (userRole !== undefined) {
      const users = await ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", userRole))
        .take(limit * 2);
      return region === undefined
        ? users.slice(0, limit)
        : users.filter((user) => user.region === region).slice(0, limit);
    }

    const users = await ctx.db
      .query("users")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .take(limit * 3);

    return region === undefined
      ? users.slice(0, limit)
      : users.filter((user) => user.region === region).slice(0, limit);
  },
});

export const verifyUser = mutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const user = await ctx.db.get(args.userId);
    if (user === null) {
      throw new Error("User not found");
    }

    if (admin.role === "admin" && user.region !== admin.region) {
      throw new Error("Unauthorized");
    }

    await ctx.db.patch(args.userId, {
      isVerified: true,
      updatedAt: Date.now(),
    });
    return await ctx.db.get(args.userId);
  },
});

export const updateRole = mutation({
  args: {
    userId: v.id("users"),
    role,
    region: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
    isVerified: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const superAdmin = await requireSuperAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (target === null) {
      throw new Error("User not found");
    }
    if (
      target._id === superAdmin._id &&
      (args.role !== "super_admin" || args.isActive === false)
    ) {
      throw new Error("You cannot demote or deactivate your own account");
    }

    // Only patch fields that were provided: `isActive` is required by the
    // schema, so patching it with `undefined` would fail validation.
    const patch: Partial<Doc<"users">> = {
      role: args.role,
      updatedAt: Date.now(),
    };
    if (args.region !== undefined) {
      patch.region = await canonicalRegion(ctx, args.region);
    }
    if (args.isActive !== undefined) patch.isActive = args.isActive;
    // A regional admin with no region can't see or do anything.
    if (args.role === "admin" && (patch.region ?? target.region) === undefined) {
      throw new Error("Choose a region before promoting this user to admin");
    }
    if (args.isVerified !== undefined) patch.isVerified = args.isVerified;

    await ctx.db.patch(args.userId, patch);
    return await ctx.db.get(args.userId);
  },
});

/**
 * Paginated user directory with optional name search. Regional admins only
 * ever see users in their own region.
 */
export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    role: v.optional(role),
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    const userRole = args.role;
    const search = args.search?.trim();

    if (search) {
      return await ctx.db
        .query("users")
        .withSearchIndex("search_fullName", (q) => {
          let filtered = q.search("fullName", search);
          if (region !== undefined) filtered = filtered.eq("region", region);
          if (userRole !== undefined) filtered = filtered.eq("role", userRole);
          if (args.includeInactive !== true) {
            filtered = filtered.eq("isActive", true);
          }
          return filtered;
        })
        .paginate(args.paginationOpts);
    }

    if (region !== undefined) {
      return await ctx.db
        .query("users")
        .withIndex("by_region_and_role", (q) =>
          userRole !== undefined
            ? q.eq("region", region).eq("role", userRole)
            : q.eq("region", region),
        )
        .order("desc")
        .paginate(args.paginationOpts);
    }
    if (userRole !== undefined) {
      return await ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", userRole))
        .order("desc")
        .paginate(args.paginationOpts);
    }
    if (args.includeInactive === true) {
      return await ctx.db
        .query("users")
        .order("desc")
        .paginate(args.paginationOpts);
    }
    return await ctx.db
      .query("users")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

const COUNT_CAP = 1000;

/** Headline user numbers for the admin's scope (capped at 1000 each). */
export const counts = query({
  args: {},
  handler: async (ctx) => {
    const admin = await requireAdmin(ctx);
    const region = adminRegionScope(admin);
    const users =
      region !== undefined
        ? await ctx.db
            .query("users")
            .withIndex("by_region_and_role", (q) => q.eq("region", region))
            .take(COUNT_CAP)
        : await ctx.db.query("users").take(COUNT_CAP);
    return {
      total: users.length,
      admins: users.filter(
        (user) => user.role === "admin" || user.role === "super_admin",
      ).length,
      unverified: users.filter((user) => user.isActive && !user.isVerified)
        .length,
      inactive: users.filter((user) => !user.isActive).length,
      withoutRegion: users.filter(
        (user) => user.role === "admin" && user.region === undefined,
      ).length,
      capped: users.length === COUNT_CAP,
    };
  },
});
