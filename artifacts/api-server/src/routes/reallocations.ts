import { Router } from "express";
import { db } from "@workspace/db";
import { reallocationsTable, capexItemsTable, usersTable, activityLogTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreateReallocationBody,
  UpdateReallocationBody,
  GetReallocationParams,
  UpdateReallocationParams,
  ListReallocationsQueryParams,
} from "@workspace/api-zod";

const router = Router();

async function enrichReallocation(r: typeof reallocationsTable.$inferSelect) {
  const [fromCapex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, r.fromCapexId));
  const [toCapex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, r.toCapexId));
  const childCapex = r.childCapexId
    ? (await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, r.childCapexId)))[0]
    : null;
  const [requestedBy] = await db.select().from(usersTable).where(eq(usersTable.id, r.requestedById));
  const approvedBy = r.approvedById
    ? (await db.select().from(usersTable).where(eq(usersTable.id, r.approvedById)))[0]
    : null;

  return {
    id: r.id,
    reallocationNumber: r.reallocationNumber,
    fromCapexId: r.fromCapexId,
    fromCapexCode: fromCapex?.capexCode ?? null,
    toCapexId: r.toCapexId,
    toCapexCode: toCapex?.capexCode ?? null,
    childCapexId: r.childCapexId ?? null,
    childCapexCode: childCapex?.capexCode ?? null,
    amount: Number(r.amount),
    reason: r.reason,
    status: r.status,
    requestedById: r.requestedById,
    requestedByName: requestedBy?.name ?? null,
    approvedById: r.approvedById,
    approvedByName: approvedBy?.name ?? null,
    approvedAt: r.approvedAt,
    rejectionReason: r.rejectionReason,
    createdAt: r.createdAt,
  };
}

router.get("/reallocations", async (req, res) => {
  const query = ListReallocationsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.capexId) {
      conditions.push(
        sql`(${reallocationsTable.fromCapexId} = ${query.data.capexId} OR ${reallocationsTable.toCapexId} = ${query.data.capexId})`
      );
    }
    if (query.data.status) conditions.push(sql`${reallocationsTable.status} = ${query.data.status}`);

    const rows = await db
      .select()
      .from(reallocationsTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(reallocationsTable.createdAt);

    const result = await Promise.all(rows.map(enrichReallocation));
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/reallocations", async (req, res) => {
  const body = CreateReallocationBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const countResult = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(reallocationsTable);
    const seq = (Number(countResult[0]?.count ?? 0) + 1).toString().padStart(3, "0");
    const year = new Date().getFullYear();
    const reallocationNumber = `REALL-${year}-${seq}`;

    const [r] = await db.insert(reallocationsTable).values({
      ...body.data,
      reallocationNumber,
      amount: String(body.data.amount),
    }).returning();

    await db.insert(activityLogTable).values({
      type: "reallocation_created",
      description: `Reallocation request for ${body.data.amount}`,
      entityType: "reallocation",
      entityId: r.id,
      userId: body.data.requestedById,
      amount: String(body.data.amount),
      status: "pending",
    });

    res.status(201).json(await enrichReallocation(r));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/reallocations/:id", async (req, res) => {
  const params = GetReallocationParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [r] = await db.select().from(reallocationsTable).where(eq(reallocationsTable.id, params.data.id));
    if (!r) return res.status(404).json({ error: "Not found" });
    res.json(await enrichReallocation(r));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/reallocations/:id", async (req, res) => {
  const params = UpdateReallocationParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateReallocationBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const updateData: Record<string, unknown> = { ...body.data, updatedAt: new Date() };
    if (body.data.status === "approved") updateData.approvedAt = new Date();

    const [r] = await db
      .update(reallocationsTable)
      .set(updateData)
      .where(eq(reallocationsTable.id, params.data.id))
      .returning();
    if (!r) return res.status(404).json({ error: "Not found" });

    if (body.data.status && body.data.approvedById) {
      await db.insert(activityLogTable).values({
        type: `reallocation_${body.data.status}`,
        description: `Reallocation ${body.data.status}`,
        entityType: "reallocation",
        entityId: r.id,
        userId: body.data.approvedById,
        amount: String(r.amount),
        status: body.data.status,
      });
    }

    res.json(await enrichReallocation(r));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
