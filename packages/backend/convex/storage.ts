import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./auth";

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const getUrl = query({
  args: {
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    // Files are evidence photos, missing-person photos and profile pictures.
    // Admins may resolve any of them; other users only their own profile image
    // (URLs for their own uploads are already stored on their records).
    const isAdmin = user.role === "admin" || user.role === "super_admin";
    if (!isAdmin && user.profileImageId !== args.storageId) {
      throw new Error("Unauthorized");
    }
    return await ctx.storage.getUrl(args.storageId);
  },
});
