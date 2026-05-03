import { pgTable, serial, text, integer, numeric, timestamp, date, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";
import { usersTable } from "./users";

export const capexStatusEnum = pgEnum("capex_status", ["active", "closed", "on_hold"]);

export const capexItemsTable = pgTable("capex_items", {
  id: serial("id").primaryKey(),
  capexCode: text("capex_code").notNull().unique(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  parentCapexId: integer("parent_capex_id"),
  description: text("description").notNull(),
  category: text("category"),
  segment: text("segment"),
  strategicDirect: text("strategic_direct"),
  operationalType: text("operational_type"),
  costCenterCode: text("cost_center_code"),
  approvedBudget: numeric("approved_budget", { precision: 18, scale: 2 }).notNull(),
  year: integer("year").notNull(),
  status: capexStatusEnum("status").notNull().default("active"),
  ownerId: integer("owner_id").references(() => usersTable.id),
  grDate: date("gr_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertCapexItemSchema = createInsertSchema(capexItemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCapexItem = z.infer<typeof insertCapexItemSchema>;
export type CapexItem = typeof capexItemsTable.$inferSelect;
