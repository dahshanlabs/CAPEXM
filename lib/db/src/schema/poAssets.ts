import { pgTable, serial, text, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { purchaseOrdersTable } from "./purchaseOrders";

export const poAssetsTable = pgTable("po_assets", {
  id: serial("id").primaryKey(),
  capexId: integer("capex_id").notNull(),
  poId: integer("po_id").references(() => purchaseOrdersTable.id, { onDelete: "set null" }),
  budgetRequestId: integer("budget_request_id"),
  assetNumber: text("asset_number").notNull().unique(),
  description: text("description").notNull(),
  serialNumber: text("serial_number"),
  assetTag: text("asset_tag"),
  location: text("location"),
  unitCost: numeric("unit_cost", { precision: 18, scale: 2 }),
  condition: text("condition").notNull().default("new"),
  receivedAt: timestamp("received_at"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPoAssetSchema = createInsertSchema(poAssetsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPoAsset = z.infer<typeof insertPoAssetSchema>;
export type PoAsset = typeof poAssetsTable.$inferSelect;
