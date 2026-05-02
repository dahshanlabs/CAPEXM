import { pgTable, serial, text, integer, numeric, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { capexItemsTable } from "./capexItems";
import { usersTable } from "./users";

export const forecastStatusEnum = pgEnum("forecast_status", ["draft", "submitted", "approved"]);

export const forecastsTable = pgTable("forecasts", {
  id: serial("id").primaryKey(),
  capexId: integer("capex_id").notNull().references(() => capexItemsTable.id),
  year: integer("year").notNull(),
  quarter: integer("quarter").notNull(),
  month1: numeric("month1", { precision: 18, scale: 2 }).notNull().default("0"),
  month2: numeric("month2", { precision: 18, scale: 2 }).notNull().default("0"),
  month3: numeric("month3", { precision: 18, scale: 2 }).notNull().default("0"),
  submittedById: integer("submitted_by_id").notNull().references(() => usersTable.id),
  status: forecastStatusEnum("status").notNull().default("draft"),
  notes: text("notes"),
  submittedAt: timestamp("submitted_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertForecastSchema = createInsertSchema(forecastsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertForecast = z.infer<typeof insertForecastSchema>;
export type Forecast = typeof forecastsTable.$inferSelect;
