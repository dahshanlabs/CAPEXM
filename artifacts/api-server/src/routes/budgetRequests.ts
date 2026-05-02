import { Router } from "express";
import { db } from "@workspace/db";
import { budgetRequestsTable, capexItemsTable, usersTable, activityLogTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreateBudgetRequestBody,
  UpdateBudgetRequestBody,
  GetBudgetRequestParams,
  UpdateBudgetRequestParams,
  ListBudgetRequestsQueryParams,
} from "@workspace/api-zod";

const router = Router();

async function enrichBudgetRequest(br: typeof budgetRequestsTable.$inferSelect) {
  const [capex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, br.capexId));
  const [requestedBy] = await db.select().from(usersTable).where(eq(usersTable.id, br.requestedById));
  const approvedBy = br.approvedById
    ? (await db.select().from(usersTable).where(eq(usersTable.id, br.approvedById)))[0]
    : null;

  return {
    id: br.id,
    prNumber: br.prNumber,
    capexId: br.capexId,
    capexCode: capex?.capexCode ?? null,
    requestedById: br.requestedById,
    requestedByName: requestedBy?.name ?? null,
    amount: Number(br.amount),
    purpose: br.purpose,
    vendorName: br.vendorName,
    status: br.status,
    workflowStep: br.workflowStep,
    approvedById: br.approvedById,
    approvedByName: approvedBy?.name ?? null,
    approvedAt: br.approvedAt,
    rejectionReason: br.rejectionReason,
    notes: br.notes,
    purchaseOrderId: br.purchaseOrderId,
    createdAt: br.createdAt,
    updatedAt: br.updatedAt,
  };
}

router.get("/budget-requests", async (req, res) => {
  const query = ListBudgetRequestsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.capexId) conditions.push(eq(budgetRequestsTable.capexId, query.data.capexId));
    if (query.data.status) conditions.push(sql`${budgetRequestsTable.status} = ${query.data.status}`);
    if (query.data.requestedBy) conditions.push(eq(budgetRequestsTable.requestedById, query.data.requestedBy));

    const rows = await db
      .select()
      .from(budgetRequestsTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(budgetRequestsTable.createdAt);

    const result = await Promise.all(rows.map(enrichBudgetRequest));
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/budget-requests", async (req, res) => {
  const body = CreateBudgetRequestBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [br] = await db.insert(budgetRequestsTable).values({
      ...body.data,
      amount: String(body.data.amount),
      status: "pending",
      workflowStep: "submitted",
    }).returning();

    // Auto-generate PR number after insert (uses the real id)
    const year = new Date().getFullYear();
    const prNumber = `PR-${year}-${String(br.id).padStart(4, "0")}`;
    await db.update(budgetRequestsTable).set({ prNumber }).where(eq(budgetRequestsTable.id, br.id));

    await db.insert(activityLogTable).values({
      type: "budget_request_created",
      description: `Budget request submitted for ${body.data.amount}`,
      entityType: "budget_request",
      entityId: br.id,
      userId: body.data.requestedById,
      amount: String(body.data.amount),
      status: "pending",
    });

    res.status(201).json(await enrichBudgetRequest(br));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/budget-requests/:id", async (req, res) => {
  const params = GetBudgetRequestParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [br] = await db.select().from(budgetRequestsTable).where(eq(budgetRequestsTable.id, params.data.id));
    if (!br) return res.status(404).json({ error: "Not found" });
    res.json(await enrichBudgetRequest(br));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/budget-requests/:id", async (req, res) => {
  const params = UpdateBudgetRequestParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateBudgetRequestBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const updateData: Record<string, unknown> = { ...body.data, updatedAt: new Date() };
    if (body.data.status === "approved") updateData.approvedAt = new Date();

    const [br] = await db
      .update(budgetRequestsTable)
      .set(updateData)
      .where(eq(budgetRequestsTable.id, params.data.id))
      .returning();
    if (!br) return res.status(404).json({ error: "Not found" });

    if (body.data.status && body.data.approvedById) {
      await db.insert(activityLogTable).values({
        type: `budget_request_${body.data.status}`,
        description: `Budget request ${body.data.status}`,
        entityType: "budget_request",
        entityId: br.id,
        userId: body.data.approvedById,
        amount: String(br.amount),
        status: body.data.status,
      });
    }

    res.json(await enrichBudgetRequest(br));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
