import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const category = v.union(
  v.literal("Power tools"),
  v.literal("Garden"),
  v.literal("Kitchen"),
  v.literal("Camping"),
  v.literal("Hand tools"),
  v.literal("Other"),
);
const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    displayName: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    trustedLender: v.boolean(),
  }).index("by_clerk_id", ["clerkId"]),
  tools: defineTable({
    ownerId: v.string(),
    name: v.string(),
    category,
    condition: v.union(
      v.literal("Like new"),
      v.literal("Good"),
      v.literal("Well loved"),
    ),
    description: v.string(),
    isListed: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_listed", ["isListed"]),
  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.string(),
    lenderId: v.string(),
    startAt: v.number(),
    dueAt: v.number(),
    status: loanStatus,
    lastActorRole: v.optional(v.union(v.literal("borrower"), v.literal("lender"))),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tool", ["toolId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_due", ["status", "dueAt"]),
  automationEvents: defineTable({
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder"),
    ),
    status: v.union(v.literal("sent"), v.literal("failed")),
    createdAt: v.number(),
    detail: v.optional(v.string()),
    idempotencyKey: v.optional(v.string()),
  })
    .index("by_loan", ["loanId"])
    .index("by_idempotency_key", ["idempotencyKey"]),
});
