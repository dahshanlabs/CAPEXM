import { Router } from "express";
import { db } from "@workspace/db";
import { paymentRequestsTable, purchaseOrdersTable, usersTable, activityLogTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreatePaymentRequestBody,
  UpdatePaymentRequestBody,
  GetPaymentRequestParams,
  UpdatePaymentRequestParams,
  ListPaymentRequestsQueryParams,
} from "@workspace/api-zod";

const router = Router();

async function enrichPaymentRequest(pr: typeof paymentRequestsTable.$inferSelect) {
  const [po] = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.id, pr.purchaseOrderId));
  const [requestedBy] = await db.select().from(usersTable).where(eq(usersTable.id, pr.requestedById));

  return {
    id: pr.id,
    purchaseOrderId: pr.purchaseOrderId,
    poNumber: po?.poNumber ?? null,
    amount: Number(pr.amount),
    swiftReference: pr.swiftReference,
    status: pr.status,
    requestedById: pr.requestedById,
    requestedByName: requestedBy?.name ?? null,
    bankDetails: pr.bankDetails,
    notes: pr.notes,
    sentAt: pr.sentAt,
    completedAt: pr.completedAt,
    createdAt: pr.createdAt,
    updatedAt: pr.updatedAt,
  };
}

router.get("/payment-requests", async (req, res) => {
  const query = ListPaymentRequestsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.poId) conditions.push(eq(paymentRequestsTable.purchaseOrderId, query.data.poId));
    if (query.data.status) conditions.push(sql`${paymentRequestsTable.status} = ${query.data.status}`);

    const rows = await db
      .select()
      .from(paymentRequestsTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(paymentRequestsTable.createdAt);

    const result = await Promise.all(rows.map(enrichPaymentRequest));
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/payment-requests", async (req, res) => {
  const body = CreatePaymentRequestBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [pr] = await db.insert(paymentRequestsTable).values({
      ...body.data,
      amount: String(body.data.amount),
    }).returning();

    await db.insert(activityLogTable).values({
      type: "payment_request_created",
      description: `Payment request of ${body.data.amount} submitted`,
      entityType: "payment_request",
      entityId: pr.id,
      userId: body.data.requestedById,
      amount: String(body.data.amount),
      status: "pending",
    });

    res.status(201).json(await enrichPaymentRequest(pr));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/payment-requests/:id", async (req, res) => {
  const params = GetPaymentRequestParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [pr] = await db.select().from(paymentRequestsTable).where(eq(paymentRequestsTable.id, params.data.id));
    if (!pr) return res.status(404).json({ error: "Not found" });
    res.json(await enrichPaymentRequest(pr));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/payment-requests/:id", async (req, res) => {
  const params = UpdatePaymentRequestParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdatePaymentRequestBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const updateData: Record<string, unknown> = { ...body.data, updatedAt: new Date() };

    const [pr] = await db
      .update(paymentRequestsTable)
      .set(updateData)
      .where(eq(paymentRequestsTable.id, params.data.id))
      .returning();
    if (!pr) return res.status(404).json({ error: "Not found" });

    res.json(await enrichPaymentRequest(pr));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
