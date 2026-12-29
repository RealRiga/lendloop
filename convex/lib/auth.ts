import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type AuthCtx = QueryCtx | MutationCtx;

export async function requireClerkId(ctx: AuthCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Authentication required.");
  return identity.subject;
}

export async function getProfile(ctx: AuthCtx, clerkId: string) {
  return ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
    .unique();
}

export async function requireAdmin(ctx: AuthCtx, clerkId: string) {
  const profile = await getProfile(ctx, clerkId);
  if (profile?.role !== "admin") {
    throw new ConvexError("Administrator access required.");
  }
  return profile;
}
