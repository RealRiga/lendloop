import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getProfile, requireAdmin, requireClerkId } from "./lib/auth";

const category = v.union(
  v.literal("Power tools"),
  v.literal("Garden"),
  v.literal("Kitchen"),
  v.literal("Camping"),
  v.literal("Hand tools"),
  v.literal("Other"),
);
const condition = v.union(
  v.literal("Like new"),
  v.literal("Good"),
  v.literal("Well loved"),
);

export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const [tools, activeLoans] = await Promise.all([
      ctx.db
        .query("tools")
        .withIndex("by_listed", (q) => q.eq("isListed", true))
        .collect(),
      ctx.db
        .query("loans")
        .withIndex("by_status_due", (q) =>
          q.eq("status", "approved").gte("dueAt", Date.now()),
        )
        .collect(),
    ]);
    const now = Date.now();
    return tools
      .filter(
        (tool) =>
          !activeLoans.some(
            (loan) =>
              loan.toolId === tool._id &&
              loan.startAt <= now &&
              loan.dueAt >= now,
          ),
      )
      .map(({ _id, name, category: toolCategory }) => ({
        id: _id,
        name,
        category: toolCategory,
      }));
  },
});

export const listAll = query({
  args: { category: v.optional(category) },
  handler: async (ctx, args) => {
    const clerkId = await requireClerkId(ctx);
    const profile = await getProfile(ctx, clerkId);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_listed", (q) => q.eq("isListed", true))
      .collect();
    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_due", (q) =>
        q.eq("status", "approved").gte("dueAt", Date.now()),
      )
      .collect();
    const now = Date.now();

    const results = await Promise.all(
      tools
        .filter((tool) => !args.category || tool.category === args.category)
        .map(async (tool) => {
          const owner = await getProfile(ctx, tool.ownerId);
          const currentlyBorrowed = activeLoans.some(
            (loan) =>
              loan.toolId === tool._id &&
              loan.startAt <= now &&
              loan.dueAt >= now,
          );
          return {
            id: tool._id,
            name: tool.name,
            category: tool.category,
            condition: tool.condition,
            description: tool.description,
            ownerId: tool.ownerId,
            ownerName: owner?.displayName ?? "Neighbor",
            ownerTrusted: owner?.trustedLender ?? false,
            isAvailable: !currentlyBorrowed,
            isMine: tool.ownerId === clerkId,
            canRemove: profile?.role === "admin",
          };
        }),
    );
    return results;
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category,
    condition,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireClerkId(ctx);
    if (args.name.trim().length < 2 || args.name.trim().length > 80) {
      throw new ConvexError("Tool name must be 2–80 characters.");
    }
    if (args.description.trim().length > 500) {
      throw new ConvexError("Description must be 500 characters or fewer.");
    }
    const now = Date.now();
    return ctx.db.insert("tools", {
      ...args,
      name: args.name.trim(),
      description: args.description.trim(),
      ownerId,
      isListed: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const clerkId = await requireClerkId(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== clerkId) {
      throw new ConvexError("You can only edit your own listings.");
    }
    if (args.name.trim().length < 2 || args.name.trim().length > 80) {
      throw new ConvexError("Tool name must be 2–80 characters.");
    }
    if (args.description.trim().length > 500) {
      throw new ConvexError("Description must be 500 characters or fewer.");
    }
    await ctx.db.patch(tool._id, {
      name: args.name.trim(),
      category: args.category,
      condition: args.condition,
      description: args.description.trim(),
      updatedAt: Date.now(),
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const clerkId = await requireClerkId(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== clerkId) {
      await requireAdmin(ctx, clerkId);
    }
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    if (loans.some((loan) => loan.status === "approved")) {
      throw new ConvexError("A listing with an active loan cannot be removed.");
    }
    await ctx.db.delete(tool._id);
  },
});
