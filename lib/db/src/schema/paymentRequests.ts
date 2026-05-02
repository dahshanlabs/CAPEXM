import { pgTable, serial, text, integer, numeric, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { purchaseOrdersTable } from "./purchaseOrders";
import { usersTable } from "./users";

export const paymentStatusEnum = pgEnum("payment_status", ["pending", "sent", "completed", "rejected"]);

export const paymentRequestsTable = pgTable("payment_requests", {
  id: serial("id").primaryKey(),
  purchaseOrderId: integer("purchase_order_id").notNull().references(() => purchaseOrdersTable.id),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  swiftReference: text("swift_reference"),
  status: paymentStatusEnum("status").notNull().default("pending"),
  requestedById: integer("requested_by_id").notNull().references(() => usersTable.id),
  bankDetails: text("bank_details"),
  notes: text("notes"),
  sentAt: timestamp("sent_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPaymentRequestSchema = createInsertSchema(paymentRequestsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPaymentRequest = z.infer<typeof insertPaymentRequestSchema>;
export type PaymentRequest = typeof paymentRequestsTable.$inferSelect;
