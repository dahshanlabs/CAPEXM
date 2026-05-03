import { Router } from "express";
import { db } from "@workspace/db";
import { capexItemsTable, projectsTable, usersTable, purchaseOrdersTable, reallocationsTable } from "@workspace/db";
import { eq, and, sql, or } from "drizzle-orm";
import {
  CreateCapexItemBody,
  UpdateCapexItemBody,
  GetCapexItemParams,
  UpdateCapexItemParams,
  DeleteCapexItemParams,
  GetCapexItemChildrenParams,
  GetCapexBudgetSummaryParams,
  ListCapexItemsQueryParams,
} from "@workspace/api-zod";

const router = Router();

async function getCapexWithSummary(capexId: number) {
  // Committed = all POs that are committed/partially_paid/paid
  const committedResult = await db
    .select({ total: sql<number>`COALESCE(SUM(${purchaseOrdersTable.amount}), 0)` })
    .from(purchaseOrdersTable)
    .where(
      and(
        eq(purchaseOrdersTable.capexId, capexId),
        sql`${purchaseOrdersTable.status} IN ('committed', 'partially_paid', 'paid')`
      )
    );
  const paidResult = await db
    .select({ total: sql<number>`COALESCE(SUM(${purchaseOrdersTable.amount}), 0)` })
    .from(purchaseOrdersTable)
    .where(and(eq(purchaseOrdersTable.capexId, capexId), eq(purchaseOrdersTable.status, "paid")));

  return {
    committedAmount: Number(committedResult[0]?.total ?? 0),
    paidAmount: Number(paidResult[0]?.total ?? 0),
  };
}

router.get("/capex-items", async (req, res) => {
  const query = ListCapexItemsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.projectId) conditions.push(eq(capexItemsTable.projectId, query.data.projectId));
    if (query.data.year) conditions.push(eq(capexItemsTable.year, query.data.year));
    if (query.data.parentId) conditions.push(eq(capexItemsTable.parentCapexId, query.data.parentId));
    if (query.data.status) conditions.push(sql`${capexItemsTable.status} = ${query.data.status}`);
    if (query.data.category) conditions.push(eq(capexItemsTable.category, query.data.category));

    const rows = await db
      .select({
        id: capexItemsTable.id,
        capexCode: capexItemsTable.capexCode,
        projectId: capexItemsTable.projectId,
        projectCode: projectsTable.projectCode,
        projectName: projectsTable.name,
        parentCapexId: capexItemsTable.parentCapexId,
        description: capexItemsTable.description,
        category: capexItemsTable.category,
        segment: capexItemsTable.segment,
        strategicDirect: capexItemsTable.strategicDirect,
        operationalType: capexItemsTable.operationalType,
        costCenterCode: capexItemsTable.costCenterCode,
        approvedBudget: capexItemsTable.approvedBudget,
        year: capexItemsTable.year,
        status: capexItemsTable.status,
        ownerId: capexItemsTable.ownerId,
        ownerName: usersTable.name,
        grDate: capexItemsTable.grDate,
        createdAt: capexItemsTable.createdAt,
      })
      .from(capexItemsTable)
      .leftJoin(projectsTable, eq(capexItemsTable.projectId, projectsTable.id))
      .leftJoin(usersTable, eq(capexItemsTable.ownerId, usersTable.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(capexItemsTable.capexCode);

    const result = await Promise.all(
      rows.map(async (r) => {
        const { committedAmount, paidAmount } = await getCapexWithSummary(r.id);
        return {
          ...r,
          approvedBudget: Number(r.approvedBudget),
          committedAmount,
          paidAmount,
          remainingBudget: Number(r.approvedBudget) - committedAmount,
        };
      })
    );
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/capex-items", async (req, res) => {
  const body = CreateCapexItemBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [item] = await db.insert(capexItemsTable).values({
      ...body.data,
      approvedBudget: String(body.data.approvedBudget),
    }).returning();
    res.status(201).json({
      ...item,
      approvedBudget: Number(item.approvedBudget),
      committedAmount: 0,
      paidAmount: 0,
      remainingBudget: Number(item.approvedBudget),
      projectCode: null,
      projectName: null,
      ownerName: null,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/capex-items/:id", async (req, res) => {
  const params = GetCapexItemParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [row] = await db
      .select({
        id: capexItemsTable.id,
        capexCode: capexItemsTable.capexCode,
        projectId: capexItemsTable.projectId,
        projectCode: projectsTable.projectCode,
        projectName: projectsTable.name,
        parentCapexId: capexItemsTable.parentCapexId,
        description: capexItemsTable.description,
        category: capexItemsTable.category,
        segment: capexItemsTable.segment,
        strategicDirect: capexItemsTable.strategicDirect,
        operationalType: capexItemsTable.operationalType,
        costCenterCode: capexItemsTable.costCenterCode,
        approvedBudget: capexItemsTable.approvedBudget,
        year: capexItemsTable.year,
        status: capexItemsTable.status,
        ownerId: capexItemsTable.ownerId,
        ownerName: usersTable.name,
        grDate: capexItemsTable.grDate,
        createdAt: capexItemsTable.createdAt,
      })
      .from(capexItemsTable)
      .leftJoin(projectsTable, eq(capexItemsTable.projectId, projectsTable.id))
      .leftJoin(usersTable, eq(capexItemsTable.ownerId, usersTable.id))
      .where(eq(capexItemsTable.id, params.data.id));

    if (!row) return res.status(404).json({ error: "Not found" });
    const { committedAmount, paidAmount } = await getCapexWithSummary(row.id);
    res.json({
      ...row,
      approvedBudget: Number(row.approvedBudget),
      committedAmount,
      paidAmount,
      remainingBudget: Number(row.approvedBudget) - committedAmount,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/capex-items/:id", async (req, res) => {
  const params = UpdateCapexItemParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateCapexItemBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const updateData: Record<string, unknown> = { ...body.data, updatedAt: new Date() };
    if (body.data.approvedBudget !== undefined) updateData.approvedBudget = String(body.data.approvedBudget);
    const [item] = await db.update(capexItemsTable).set(updateData).where(eq(capexItemsTable.id, params.data.id)).returning();
    if (!item) return res.status(404).json({ error: "Not found" });
    const { committedAmount, paidAmount } = await getCapexWithSummary(item.id);
    res.json({
      ...item,
      approvedBudget: Number(item.approvedBudget),
      committedAmount,
      paidAmount,
      remainingBudget: Number(item.approvedBudget) - committedAmount,
      projectCode: null,
      projectName: null,
      ownerName: null,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/capex-items/:id", async (req, res) => {
  const params = DeleteCapexItemParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    await db.delete(capexItemsTable).where(eq(capexItemsTable.id, params.data.id));
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/capex-items/:id/children", async (req, res) => {
  const params = GetCapexItemChildrenParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const rows = await db
      .select({
        id: capexItemsTable.id,
        capexCode: capexItemsTable.capexCode,
        projectId: capexItemsTable.projectId,
        projectCode: projectsTable.projectCode,
        projectName: projectsTable.name,
        parentCapexId: capexItemsTable.parentCapexId,
        description: capexItemsTable.description,
        category: capexItemsTable.category,
        segment: capexItemsTable.segment,
        strategicDirect: capexItemsTable.strategicDirect,
        operationalType: capexItemsTable.operationalType,
        costCenterCode: capexItemsTable.costCenterCode,
        approvedBudget: capexItemsTable.approvedBudget,
        year: capexItemsTable.year,
        status: capexItemsTable.status,
        ownerId: capexItemsTable.ownerId,
        ownerName: usersTable.name,
        grDate: capexItemsTable.grDate,
        createdAt: capexItemsTable.createdAt,
      })
      .from(capexItemsTable)
      .leftJoin(projectsTable, eq(capexItemsTable.projectId, projectsTable.id))
      .leftJoin(usersTable, eq(capexItemsTable.ownerId, usersTable.id))
      .where(eq(capexItemsTable.parentCapexId, params.data.id));

    const result = await Promise.all(
      rows.map(async (r) => {
        const { committedAmount, paidAmount } = await getCapexWithSummary(r.id);
        return {
          ...r,
          approvedBudget: Number(r.approvedBudget),
          committedAmount,
          paidAmount,
          remainingBudget: Number(r.approvedBudget) - committedAmount,
        };
      })
    );
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/capex-items/:id/budget-summary", async (req, res) => {
  const params = GetCapexBudgetSummaryParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [item] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, params.data.id));
    if (!item) return res.status(404).json({ error: "Not found" });

    const reallocIn = await db
      .select({ total: sql<number>`COALESCE(SUM(${reallocationsTable.amount}), 0)` })
      .from(reallocationsTable)
      .where(and(eq(reallocationsTable.toCapexId, params.data.id), eq(reallocationsTable.status, "approved")));

    const reallocOut = await db
      .select({ total: sql<number>`COALESCE(SUM(${reallocationsTable.amount}), 0)` })
      .from(reallocationsTable)
      .where(and(eq(reallocationsTable.fromCapexId, params.data.id), eq(reallocationsTable.status, "approved")));

    const { committedAmount, paidAmount } = await getCapexWithSummary(params.data.id);
    const approvedBudget = Number(item.approvedBudget);
    const reallocatedIn = Number(reallocIn[0]?.total ?? 0);
    const reallocatedOut = Number(reallocOut[0]?.total ?? 0);
    const effectiveBudget = approvedBudget + reallocatedIn - reallocatedOut;

    res.json({
      capexId: item.id,
      capexCode: item.capexCode,
      description: item.description,
      approvedBudget,
      reallocatedIn,
      reallocatedOut,
      effectiveBudget,
      committedPOs: committedAmount,
      paidAmount,
      remainingVsCommitted: effectiveBudget - committedAmount,
      remainingVsPaid: effectiveBudget - paidAmount,
      utilizationPercent: effectiveBudget > 0 ? Math.round((committedAmount / effectiveBudget) * 100) : 0,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
