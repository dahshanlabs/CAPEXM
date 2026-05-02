import { Router } from "express";
import { db } from "@workspace/db";
import { purchaseOrdersTable, capexItemsTable, usersTable, activityLogTable, budgetRequestsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreatePurchaseOrderBody,
  UpdatePurchaseOrderBody,
  GetPurchaseOrderParams,
  UpdatePurchaseOrderParams,
  ListPurchaseOrdersQueryParams,
} from "@workspace/api-zod";

const router = Router();

async function enrichPO(po: typeof purchaseOrdersTable.$inferSelect) {
  const [capex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, po.capexId));
  const [createdBy] = await db.select().from(usersTable).where(eq(usersTable.id, po.createdById));
  const budgetRequest = po.budgetRequestId
    ? (await db.select().from(budgetRequestsTable).where(eq(budgetRequestsTable.id, po.budgetRequestId)))[0]
    : null;

  return {
    id: po.id,
    poNumber: po.poNumber,
    capexId: po.capexId,
    capexCode: capex?.capexCode ?? null,
    budgetRequestId: po.budgetRequestId,
    prNumber: budgetRequest?.prNumber ?? null,
    vendorName: po.vendorName,
    vendorEmail: po.vendorEmail,
    description: po.description,
    amount: Number(po.amount),
    status: po.status,
    poDate: po.poDate,
    expectedDelivery: po.expectedDelivery,
    createdById: po.createdById,
    createdByName: createdBy?.name ?? null,
    notes: po.notes,
    createdAt: po.createdAt,
    updatedAt: po.updatedAt,
  };
}

router.get("/purchase-orders", async (req, res) => {
  const query = ListPurchaseOrdersQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.capexId) conditions.push(eq(purchaseOrdersTable.capexId, query.data.capexId));
    if (query.data.status) conditions.push(sql`${purchaseOrdersTable.status} = ${query.data.status}`);

    const rows = await db
      .select()
      .from(purchaseOrdersTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(purchaseOrdersTable.createdAt);

    const result = await Promise.all(rows.map(enrichPO));
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/purchase-orders", async (req, res) => {
  const body = CreatePurchaseOrderBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [po] = await db.insert(purchaseOrdersTable).values({
      ...body.data,
      amount: String(body.data.amount),
      status: "committed",
    }).returning();

    await db.insert(activityLogTable).values({
      type: "po_created",
      description: `PO ${po.poNumber} created for ${body.data.vendorName}`,
      entityType: "purchase_order",
      entityId: po.id,
      userId: body.data.createdById,
      amount: String(body.data.amount),
      status: "committed",
    });

    res.status(201).json(await enrichPO(po));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/purchase-orders/:id", async (req, res) => {
  const params = GetPurchaseOrderParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [po] = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.id, params.data.id));
    if (!po) return res.status(404).json({ error: "Not found" });
    res.json(await enrichPO(po));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/purchase-orders/:id", async (req, res) => {
  const params = UpdatePurchaseOrderParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdatePurchaseOrderBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const updateData: Record<string, unknown> = { ...body.data, updatedAt: new Date() };
    if (body.data.amount !== undefined) updateData.amount = String(body.data.amount);

    const [po] = await db.update(purchaseOrdersTable).set(updateData).where(eq(purchaseOrdersTable.id, params.data.id)).returning();
    if (!po) return res.status(404).json({ error: "Not found" });
    res.json(await enrichPO(po));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
