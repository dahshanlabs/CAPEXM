import { pgTable, serial, text, integer, numeric, timestamp, date, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { capexItemsTable } from "./capexItems";
import { usersTable } from "./users";

export const poStatusEnum = pgEnum("po_status", ["draft", "committed", "partially_paid", "paid", "cancelled"]);

export const purchaseOrdersTable = pgTable("purchase_orders", {
  id: serial("id").primaryKey(),
  poNumber: text("po_number").notNull().unique(),
  capexId: integer("capex_id").notNull().references(() => capexItemsTable.id),
  budgetRequestId: integer("budget_request_id"),
  vendorName: text("vendor_name").notNull(),
  vendorEmail: text("vendor_email"),
  description: text("description").notNull(),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  status: poStatusEnum("status").notNull().default("draft"),
  poDate: date("po_date").notNull(),
  expectedDelivery: date("expected_delivery"),
  createdById: integer("created_by_id").notNull().references(() => usersTable.id),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPurchaseOrderSchema = createInsertSchema(purchaseOrdersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPurchaseOrder = z.infer<typeof insertPurchaseOrderSchema>;
export type PurchaseOrder = typeof purchaseOrdersTable.$inferSelect;
