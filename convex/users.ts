import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getProfile, requireAdmin, requireClerkId } from "./lib/auth";

export const ensureProfile = mutation({
  args: {},
  handler: async (ctx) => {
    const clerkId = await requireClerkId(ctx);
    const identity = await ctx.auth.getUserIdentity();
    const existing = await getProfile(ctx, clerkId);
    const displayName =
      identity?.name?.trim() || identity?.preferredUsername?.trim() || "Neighbor";
    const admins = (process.env.ADMIN_CLERK_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);

    if (existing) {
      const updates: {
        displayName?: string;
        role?: "user" | "admin";
      } = {};
      if (existing.displayName !== displayName) updates.displayName = displayName;
      if (admins.includes(clerkId) && existing.role !== "admin") updates.role = "admin";
      if (Object.keys(updates).length) {
        await ctx.db.patch(existing._id, updates);
      }
      return existing._id;
    }

    return ctx.db.insert("users", {
      clerkId,
      displayName,
      role: admins.includes(clerkId) ? "admin" : "user",
      trustedLender: false,
    });
  },
});

export const currentProfile = query({
  args: {},
  handler: async (ctx) => {
    const clerkId = await requireClerkId(ctx);
    const profile = await getProfile(ctx, clerkId);
    if (!profile) return null;
    return {
      displayName: profile.displayName,
      role: profile.role,
      trustedLender: profile.trustedLender,
    };
  },
});

export const markTrustedLender = mutation({
  args: { clerkId: v.string(), trusted: v.boolean() },
  handler: async (ctx, args) => {
    const adminId = await requireClerkId(ctx);
    await requireAdmin(ctx, adminId);
    const profile = await getProfile(ctx, args.clerkId);
    if (!profile) throw new Error("Lender profile not found.");
    await ctx.db.patch(profile._id, { trustedLender: args.trusted });
  },
});
