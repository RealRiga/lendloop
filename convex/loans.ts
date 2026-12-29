import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { getProfile, requireClerkId } from "./lib/auth";

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startAt: v.number(),
    dueAt: v.number(),
  },
  handler: async (ctx, args) => {
    const borrowerId = await requireClerkId(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.isListed) throw new ConvexError("Listing not found.");
    if (tool.ownerId === borrowerId) {
      throw new ConvexError("You cannot request your own tool.");
    }
    if (
      args.startAt < Date.now() ||
      args.dueAt <= args.startAt ||
      args.dueAt - args.startAt > 1000 * 60 * 60 * 24 * 90
    ) {
      throw new ConvexError("Choose a valid date range of up to 90 days.");
    }

    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const conflict = existingLoans.some(
      (loan) =>
        loan.status === "approved" &&
        args.startAt < loan.dueAt &&
        args.dueAt > loan.startAt,
    );
    if (conflict) {
      throw new ConvexError("That tool is already booked for those dates.");
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      borrowerId,
      lenderId: tool.ownerId,
      startAt: args.startAt,
      dueAt: args.dueAt,
      status: "pending",
      lastActorRole: "borrower",
      createdAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.automation.dispatchLoanEvent, {
      loanId,
      eventType: "request_notification",
    });
    return loanId;
  },
});

export const updateStatus = mutation({
  args: {
    loanId: v.id("loans"),
    status: v.union(
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
    ),
  },
  handler: async (ctx, args) => {
    const clerkId = await requireClerkId(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new ConvexError("Request not found.");

    if (args.status === "approved" || args.status === "declined") {
      if (loan.lenderId !== clerkId) {
        throw new ConvexError("Only this tool's lender can respond.");
      }
      if (loan.status !== "pending") {
        throw new ConvexError("This request has already been answered.");
      }
      if (args.status === "approved") {
        const otherLoans = await ctx.db
          .query("loans")
          .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
          .collect();
        const conflict = otherLoans.some(
          (other) =>
            other._id !== loan._id &&
            other.status === "approved" &&
            loan.startAt < other.dueAt &&
            loan.dueAt > other.startAt,
        );
        if (conflict) {
          throw new ConvexError("Another request has booked those dates.");
        }
      }
    } else {
      if (loan.borrowerId !== clerkId && loan.lenderId !== clerkId) {
        throw new ConvexError("Only a loan participant can mark it returned.");
      }
      if (loan.status !== "approved") {
        throw new ConvexError("Only an approved loan can be returned.");
      }
    }

    await ctx.db.patch(loan._id, {
      status: args.status,
      lastActorRole: clerkId === loan.lenderId ? "lender" : "borrower",
      updatedAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.automation.dispatchLoanEvent, {
      loanId: loan._id,
      eventType: "request_notification",
    });
  },
});

export const myDashboard = query({
  args: {},
  handler: async (ctx) => {
    const clerkId = await requireClerkId(ctx);
    const [asBorrower, asLender] = await Promise.all([
      ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) => q.eq("borrowerId", clerkId))
        .collect(),
      ctx.db
        .query("loans")
        .withIndex("by_lender", (q) => q.eq("lenderId", clerkId))
        .collect(),
    ]);
    const loans = [...new Map([...asBorrower, ...asLender].map((l) => [l._id, l])).values()];
    const result = await Promise.all(
      loans.map(async (loan) => {
        const [tool, borrower, lender, events] = await Promise.all([
          ctx.db.get(loan.toolId),
          getProfile(ctx, loan.borrowerId),
          getProfile(ctx, loan.lenderId),
          ctx.db
            .query("automationEvents")
            .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
            .collect(),
        ]);
        return {
          id: loan._id,
          toolId: loan.toolId,
          toolName: tool?.name ?? "Removed listing",
          borrowerId: loan.borrowerId,
          borrowerName: borrower?.displayName ?? "Neighbor",
          lenderId: loan.lenderId,
          lenderName: lender?.displayName ?? "Neighbor",
          startAt: loan.startAt,
          dueAt: loan.dueAt,
          createdAt: loan.createdAt,
          status: loan.status,
          isBorrower: loan.borrowerId === clerkId,
          events: events
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 3)
            .map((event) => ({
              id: event._id,
              eventType: event.eventType,
              status: event.status,
              createdAt: event.createdAt,
            })),
        };
      }),
    );
    return result.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const allForAdmin = query({
  args: {},
  handler: async (ctx) => {
    const clerkId = await requireClerkId(ctx);
    const profile = await getProfile(ctx, clerkId);
    if (profile?.role !== "admin") {
      throw new ConvexError("Administrator access required.");
    }
    const loans = await ctx.db.query("loans").order("desc").collect();
    return Promise.all(
      loans.map(async (loan) => {
        const [tool, borrower, lender] = await Promise.all([
          ctx.db.get(loan.toolId),
          getProfile(ctx, loan.borrowerId),
          getProfile(ctx, loan.lenderId),
        ]);
        return {
          id: loan._id,
          toolName: tool?.name ?? "Removed listing",
          borrowerName: borrower?.displayName ?? "Neighbor",
          lenderName: lender?.displayName ?? "Neighbor",
          status: loan.status,
          dueAt: loan.dueAt,
        };
      }),
    );
  },
});

export const adminLenders = query({
  args: {},
  handler: async (ctx) => {
    const clerkId = await requireClerkId(ctx);
    const profile = await getProfile(ctx, clerkId);
    if (profile?.role !== "admin") {
      throw new ConvexError("Administrator access required.");
    }
    const users = await ctx.db.query("users").collect();
    return users.map((user) => ({
      clerkId: user.clerkId,
      displayName: user.displayName,
      trustedLender: user.trustedLender,
    }));
  },
});
