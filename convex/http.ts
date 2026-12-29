import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verifySignedRequest } from "./lib/signatures";

const http = httpRouter();

http.route({
  path: "/api/n8n/overdue",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!secret || !(await verifySignedRequest(request, "", secret))) {
      return new Response("Unauthorized", { status: 401 });
    }
    const now = Date.now();
    const dayKey = new Date(now).toISOString().slice(0, 10);
    const loans = await ctx.runQuery(internal.automation.overdueLoans, {
      now,
      dayKey,
    });
    return Response.json(loans, {
      headers: { "cache-control": "no-store" },
    });
  }),
});

http.route({
  path: "/api/n8n/reminder",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.N8N_WEBHOOK_SECRET;
    const body = await request.text();
    if (!secret || !(await verifySignedRequest(request, body, secret))) {
      return new Response("Unauthorized", { status: 401 });
    }
    let payload: { loanId?: string; idempotencyKey?: string };
    try {
      payload = JSON.parse(body);
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }
    if (
      typeof payload.loanId !== "string" ||
      typeof payload.idempotencyKey !== "string"
    ) {
      return new Response("Invalid reminder payload", { status: 400 });
    }
    try {
      const result = await ctx.runMutation(internal.automation.recordReminder, {
        loanId: payload.loanId,
        idempotencyKey: payload.idempotencyKey,
      });
      return Response.json(result);
    } catch (error) {
      return new Response(
        error instanceof Error ? error.message : "Reminder write-back failed.",
        { status: 400 },
      );
    }
  }),
});

export default http;
