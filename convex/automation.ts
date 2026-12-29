import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { getProfile } from "./lib/auth";
import { hmacHex } from "./lib/signatures";

const requestEvent = v.object({
  loanId: v.id("loans"),
  eventType: v.literal("request_notification"),
});

export const notificationData = internalQuery({
  args: requestEvent,
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Loan record no longer exists.");
    const [tool, borrower, lender] = await Promise.all([
      ctx.db.get(loan.toolId),
      getProfile(ctx, loan.borrowerId),
      getProfile(ctx, loan.lenderId),
    ]);
    const recipientRole =
      loan.status === "pending"
        ? "lender"
        : loan.lastActorRole === "lender"
          ? "borrower"
          : "lender";
    return {
      eventId: `${loan._id}:${loan.status}:${loan.updatedAt}`,
      loanId: loan._id,
      status: loan.status,
      toolName: tool?.name ?? "Removed listing",
      recipientRole,
      recipientName:
        recipientRole === "lender"
          ? lender?.displayName ?? "Neighbor"
          : borrower?.displayName ?? "Neighbor",
      dueAt: loan.dueAt,
    };
  },
});

export const recordNotification = internalMutation({
  args: {
    loanId: v.id("loans"),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: "request_notification",
      status: args.status,
      createdAt: Date.now(),
      ...(args.detail ? { detail: args.detail.slice(0, 300) } : {}),
    });
  },
});

export const dispatchLoanEvent = internalAction({
  args: requestEvent,
  handler: async (ctx, args) => {
    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.automation.recordNotification, {
        loanId: args.loanId,
        status: "failed",
        detail: "N8N_REQUEST_WEBHOOK_URL or N8N_WEBHOOK_SECRET is not configured.",
      });
      throw new Error("LendLoop request workflow is not configured.");
    }

    const payload = await ctx.runQuery(
      internal.automation.notificationData,
      args,
    );
    const body = JSON.stringify(payload);
    let response: Response | undefined;
    let lastFailure = "Request workflow did not respond.";

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const timestamp = Date.now().toString();
      const signature = await hmacHex(secret, `${timestamp}.${body}`);
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-lendloop-timestamp": timestamp,
            "x-lendloop-signature": signature,
          },
          signal: AbortSignal.timeout(10_000),
          body,
        });
        if (response.ok) break;
        lastFailure = `n8n returned HTTP ${response.status}.`;
      } catch (error) {
        lastFailure =
          error instanceof Error ? error.message : "Could not reach n8n.";
      }
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt));
      }
    }

    if (!response?.ok) {
      await ctx.runMutation(internal.automation.recordNotification, {
        loanId: args.loanId,
        status: "failed",
        detail: lastFailure,
      });
      throw new Error(`LendLoop notification failed: ${lastFailure}`);
    }
    await ctx.runMutation(internal.automation.recordNotification, {
      loanId: args.loanId,
      status: "sent",
    });
  },
});

export const overdueLoans = internalQuery({
  args: { now: v.number(), dayKey: v.string() },
  handler: async (ctx, args) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_due", (q) =>
        q.eq("status", "approved").lt("dueAt", args.now),
      )
      .collect();
    const overdue = [];
    for (const loan of loans) {
      const idempotencyKey = `${loan._id}:${args.dayKey}`;
      const existing = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotency_key", (q) =>
          q.eq("idempotencyKey", idempotencyKey),
        )
        .first();
      if (existing) continue;
      const [tool, borrower] = await Promise.all([
        ctx.db.get(loan.toolId),
        getProfile(ctx, loan.borrowerId),
      ]);
      overdue.push({
        loanId: loan._id,
        idempotencyKey,
        toolName: tool?.name ?? "Borrowed tool",
        borrowerName: borrower?.displayName ?? "Neighbor",
        dueAt: loan.dueAt,
      });
    }
    return overdue;
  },
});

export const recordReminder = internalMutation({
  args: {
    loanId: v.string(),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!loanId) throw new Error("Reminder loan id is invalid.");
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .first();
    if (existing) return { recorded: false };

    const loan = await ctx.db.get(loanId);
    if (!loan || loan.status !== "approved" || loan.dueAt >= Date.now()) {
      throw new Error("The loan is not currently overdue.");
    }
    const today = new Date().toISOString().slice(0, 10);
    if (args.idempotencyKey !== `${loanId}:${today}`) {
      throw new Error("Reminder idempotency key is invalid.");
    }
    await ctx.db.insert("automationEvents", {
      loanId,
      eventType: "overdue_reminder",
      status: "sent",
      createdAt: Date.now(),
      idempotencyKey: args.idempotencyKey,
    });
    return { recorded: true };
  },
});
