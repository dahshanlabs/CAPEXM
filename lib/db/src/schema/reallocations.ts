import { pgTable, serial, text, integer, numeric, timestamp, pgEnum } from "drizzle-orm/pg-core";

import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { capexItemsTable } from "./capexItems";
import { usersTable } from "./users";

export const reallocationStatusEnum = pgEnum("reallocation_status", ["pending", "approved", "rejected"]);

export const reallocationsTable = pgTable("reallocations", {
  id: serial("id").primaryKey(),
  reallocationNumber: text("reallocation_number"),
  fromCapexId: integer("from_capex_id").notNull().references(() => capexItemsTable.id),
  toCapexId: integer("to_capex_id").notNull().references(() => capexItemsTable.id),
  childCapexId: integer("child_capex_id").references(() => capexItemsTable.id),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  reason: text("reason").notNull(),
  status: reallocationStatusEnum("status").notNull().default("pending"),
  requestedById: integer("requested_by_id").notNull().references(() => usersTable.id),
  approvedById: integer("approved_by_id").references(() => usersTable.id),
  approvedAt: timestamp("approved_at"),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertReallocationSchema = createInsertSchema(reallocationsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertReallocation = z.infer<typeof insertReallocationSchema>;
export type Reallocation = typeof reallocationsTable.$inferSelect;
