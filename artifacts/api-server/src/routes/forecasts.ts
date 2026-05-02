import { Router } from "express";
import { db } from "@workspace/db";
import { forecastsTable, capexItemsTable, usersTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreateForecastBody,
  UpdateForecastBody,
  GetForecastParams,
  UpdateForecastParams,
  ListForecastsQueryParams,
  GetQuarterlyForecastReportQueryParams,
} from "@workspace/api-zod";

const router = Router();

async function enrichForecast(f: typeof forecastsTable.$inferSelect) {
  const [capex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, f.capexId));
  const [submittedBy] = await db.select().from(usersTable).where(eq(usersTable.id, f.submittedById));

  return {
    id: f.id,
    capexId: f.capexId,
    capexCode: capex?.capexCode ?? null,
    year: f.year,
    quarter: f.quarter,
    month1: Number(f.month1),
    month2: Number(f.month2),
    month3: Number(f.month3),
    totalForecast: Number(f.month1) + Number(f.month2) + Number(f.month3),
    submittedById: f.submittedById,
    submittedByName: submittedBy?.name ?? null,
    status: f.status,
    notes: f.notes,
    submittedAt: f.submittedAt,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  };
}

router.get("/forecasts/quarterly-report", async (req, res) => {
  const query = GetQuarterlyForecastReportQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.year) conditions.push(eq(forecastsTable.year, query.data.year));
    if (query.data.quarter) conditions.push(eq(forecastsTable.quarter, query.data.quarter));

    const rows = await db
      .select()
      .from(forecastsTable)
      .where(conditions.length ? and(...conditions) : undefined);

    const byCapexMap = new Map<number, { capexId: number; capexCode: string; description: string; month1: number; month2: number; month3: number; total: number }>();

    for (const row of rows) {
      const [capex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, row.capexId));
      const existing = byCapexMap.get(row.capexId);
      const m1 = Number(row.month1);
      const m2 = Number(row.month2);
      const m3 = Number(row.month3);
      if (existing) {
        existing.month1 += m1;
        existing.month2 += m2;
        existing.month3 += m3;
        existing.total += m1 + m2 + m3;
      } else {
        byCapexMap.set(row.capexId, {
          capexId: row.capexId,
          capexCode: capex?.capexCode ?? "",
          description: capex?.description ?? "",
          month1: m1,
          month2: m2,
          month3: m3,
          total: m1 + m2 + m3,
        });
      }
    }

    const byCapex = Array.from(byCapexMap.values());
    const totalForecast = byCapex.reduce((sum, c) => sum + c.total, 0);

    res.json({
      year: query.data.year ?? new Date().getFullYear(),
      quarter: query.data.quarter ?? Math.ceil((new Date().getMonth() + 1) / 3),
      totalForecast,
      byCapex,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/forecasts", async (req, res) => {
  const query = ListForecastsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.capexId) conditions.push(eq(forecastsTable.capexId, query.data.capexId));
    if (query.data.year) conditions.push(eq(forecastsTable.year, query.data.year));
    if (query.data.quarter) conditions.push(eq(forecastsTable.quarter, query.data.quarter));

    const rows = await db
      .select()
      .from(forecastsTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(forecastsTable.createdAt);

    const result = await Promise.all(rows.map(enrichForecast));
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/forecasts", async (req, res) => {
  const body = CreateForecastBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [f] = await db.insert(forecastsTable).values({
      ...body.data,
      month1: String(body.data.month1),
      month2: String(body.data.month2),
      month3: String(body.data.month3),
      status: "submitted",
      submittedAt: new Date(),
    }).returning();
    res.status(201).json(await enrichForecast(f));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/forecasts/:id", async (req, res) => {
  const params = GetForecastParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [f] = await db.select().from(forecastsTable).where(eq(forecastsTable.id, params.data.id));
    if (!f) return res.status(404).json({ error: "Not found" });
    res.json(await enrichForecast(f));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/forecasts/:id", async (req, res) => {
  const params = UpdateForecastParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateForecastBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (body.data.month1 !== undefined) updateData.month1 = String(body.data.month1);
    if (body.data.month2 !== undefined) updateData.month2 = String(body.data.month2);
    if (body.data.month3 !== undefined) updateData.month3 = String(body.data.month3);
    if (body.data.status !== undefined) updateData.status = body.data.status;
    if (body.data.notes !== undefined) updateData.notes = body.data.notes;

    const [f] = await db.update(forecastsTable).set(updateData).where(eq(forecastsTable.id, params.data.id)).returning();
    if (!f) return res.status(404).json({ error: "Not found" });
    res.json(await enrichForecast(f));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
