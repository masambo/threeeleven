import type { UserIdentity } from "convex/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type Ctx = QueryCtx | MutationCtx;
export type Role = Doc<"users">["role"];

const demoIdentity = {
  tokenIdentifier: "demo:user-mobile",
  subject: "demo-user-mobile",
  issuer: "demo",
  name: "Demo User",
  email: "demo@311security.local",
} as UserIdentity;

export async function requireIdentity(ctx: Ctx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    return demoIdentity;
  }
  return identity;
}

export async function getCurrentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = (await ctx.auth.getUserIdentity()) ?? demoIdentity;

  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (user === null || !user.isActive) {
    throw new Error("User profile not found");
  }
  return user;
}

export async function requireRole(
  ctx: Ctx,
  allowedRoles: Role[],
): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (!allowedRoles.includes(user.role)) {
    throw new Error("Unauthorized");
  }
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  return await requireRole(ctx, ["admin", "super_admin"]);
}

export async function requireSuperAdmin(ctx: Ctx): Promise<Doc<"users">> {
  return await requireRole(ctx, ["super_admin"]);
}

export function assertOwns(user: Doc<"users">, ownerId: Id<"users">) {
  if (user._id !== ownerId) {
    throw new Error("Unauthorized");
  }
}

export function clerkUserIdFromIdentity(identity: UserIdentity) {
  return identity.subject.split("|").pop() ?? identity.subject;
}

/**
 * The region an admin is restricted to. Super admins are unrestricted and get
 * `undefined`; a regional admin without an assigned region is rejected.
 */
export function adminRegionScope(admin: Doc<"users">): string | undefined {
  if (admin.role === "super_admin") {
    return undefined;
  }
  if (admin.region === undefined) {
    throw new Error("Admin account has no assigned region");
  }
  return admin.region;
}

/**
 * Throws unless `admin` may act on a record in `recordRegion`. By default
 * records with no region are open to every admin so that nothing (e.g. an SOS
 * from a user who never set a region) goes unseen; pass
 * `allowUnassigned: false` for national records only super admins manage.
 */
export function assertAdminCanAccessRegion(
  admin: Doc<"users">,
  recordRegion: string | undefined,
  { allowUnassigned = true }: { allowUnassigned?: boolean } = {},
) {
  const scope = adminRegionScope(admin);
  if (scope === undefined) {
    return;
  }
  if (recordRegion === undefined ? !allowUnassigned : recordRegion !== scope) {
    throw new Error("This record belongs to another region");
  }
}
