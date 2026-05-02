import { pgTable, serial, text, integer, numeric, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { capexItemsTable } from "./capexItems";
import { usersTable } from "./users";

export const budgetRequestStatusEnum = pgEnum("budget_request_status", [
  "draft", "pending", "approved", "rejected", "cancelled"
]);

export const budgetRequestsTable = pgTable("budget_requests", {
  id: serial("id").primaryKey(),
  capexId: integer("capex_id").notNull().references(() => capexItemsTable.id),
  requestedById: integer("requested_by_id").notNull().references(() => usersTable.id),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  purpose: text("purpose").notNull(),
  vendorName: text("vendor_name"),
  status: budgetRequestStatusEnum("status").notNull().default("draft"),
  workflowStep: text("workflow_step").notNull().default("initiated"),
  approvedById: integer("approved_by_id").references(() => usersTable.id),
  approvedAt: timestamp("approved_at"),
  rejectionReason: text("rejection_reason"),
  notes: text("notes"),
  purchaseOrderId: integer("purchase_order_id"),
  prNumber: text("pr_number").unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertBudgetRequestSchema = createInsertSchema(budgetRequestsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBudgetRequest = z.infer<typeof insertBudgetRequestSchema>;
export type BudgetRequest = typeof budgetRequestsTable.$inferSelect;
