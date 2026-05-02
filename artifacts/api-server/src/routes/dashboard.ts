import { Router } from "express";
import { db } from "@workspace/db";
import {
  capexItemsTable,
  projectsTable,
  usersTable,
  budgetRequestsTable,
  reallocationsTable,
  purchaseOrdersTable,
  paymentRequestsTable,
  activityLogTable,
} from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import {
  GetDashboardSummaryQueryParams,
  GetBudgetByProjectQueryParams,
  GetRecentActivityQueryParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/dashboard/summary", async (req, res) => {
  const query = GetDashboardSummaryQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const year = query.data.year ?? new Date().getFullYear();

    const [budgetRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${capexItemsTable.approvedBudget}), 0)` })
      .from(capexItemsTable)
      .where(eq(capexItemsTable.year, year));

    const [committedRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${purchaseOrdersTable.amount}), 0)` })
      .from(purchaseOrdersTable)
      .innerJoin(capexItemsTable, eq(purchaseOrdersTable.capexId, capexItemsTable.id))
      .where(
        and(
          eq(capexItemsTable.year, year),
          sql`${purchaseOrdersTable.status} IN ('committed', 'partially_paid', 'paid')`
        )
      );

    const [paidRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${purchaseOrdersTable.amount}), 0)` })
      .from(purchaseOrdersTable)
      .innerJoin(capexItemsTable, eq(purchaseOrdersTable.capexId, capexItemsTable.id))
      .where(and(eq(capexItemsTable.year, year), eq(purchaseOrdersTable.status, "paid")));

    const [activeProjectsRow] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(projectsTable)
      .where(and(eq(projectsTable.year, year), eq(projectsTable.status, "active")));

    const [capexCountRow] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(capexItemsTable)
      .where(eq(capexItemsTable.year, year));

    const [pendingBRRow] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(budgetRequestsTable)
      .where(eq(budgetRequestsTable.status, "pending"));

    const [pendingReallocRow] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(reallocationsTable)
      .where(eq(reallocationsTable.status, "pending"));

    const [pendingPayRow] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(paymentRequestsTable)
      .where(eq(paymentRequestsTable.status, "pending"));

    const totalBudget = Number(budgetRow?.total ?? 0);
    const totalCommitted = Number(committedRow?.total ?? 0);
    const totalPaid = Number(paidRow?.total ?? 0);
    const totalRemaining = totalBudget - totalCommitted;

    res.json({
      year,
      totalApprovedBudget: totalBudget,
      totalCommitted,
      totalPaid,
      totalRemaining,
      utilizationPercent: totalBudget > 0 ? Math.round((totalCommitted / totalBudget) * 100) : 0,
      activeProjects: Number(activeProjectsRow?.count ?? 0),
      totalCapexLines: Number(capexCountRow?.count ?? 0),
      pendingBudgetRequests: Number(pendingBRRow?.count ?? 0),
      pendingReallocations: Number(pendingReallocRow?.count ?? 0),
      pendingPayments: Number(pendingPayRow?.count ?? 0),
      recentMonthForecast: 0,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/dashboard/budget-by-project", async (req, res) => {
  const query = GetBudgetByProjectQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const year = query.data.year ?? new Date().getFullYear();

    const projects = await db
      .select({
        id: projectsTable.id,
        projectCode: projectsTable.projectCode,
        name: projectsTable.name,
        department: projectsTable.department,
      })
      .from(projectsTable)
      .where(eq(projectsTable.year, year));

    const result = await Promise.all(
      projects.map(async (p) => {
        const capexItems = await db.select().from(capexItemsTable).where(eq(capexItemsTable.projectId, p.id));
        const totalBudget = capexItems.reduce((s, c) => s + Number(c.approvedBudget), 0);

        let committed = 0;
        let paid = 0;
        for (const c of capexItems) {
          const [cr] = await db
            .select({ total: sql<number>`COALESCE(SUM(${purchaseOrdersTable.amount}), 0)` })
            .from(purchaseOrdersTable)
            .where(and(eq(purchaseOrdersTable.capexId, c.id), sql`${purchaseOrdersTable.status} IN ('committed', 'partially_paid', 'paid')`));
          const [pr] = await db
            .select({ total: sql<number>`COALESCE(SUM(${purchaseOrdersTable.amount}), 0)` })
            .from(purchaseOrdersTable)
            .where(and(eq(purchaseOrdersTable.capexId, c.id), eq(purchaseOrdersTable.status, "paid")));
          committed += Number(cr?.total ?? 0);
          paid += Number(pr?.total ?? 0);
        }

        return {
          projectId: p.id,
          projectCode: p.projectCode,
          projectName: p.name,
          department: p.department ?? "",
          totalBudget,
          committed,
          paid,
          remaining: totalBudget - committed,
          utilizationPercent: totalBudget > 0 ? Math.round((committed / totalBudget) * 100) : 0,
          capexCount: capexItems.length,
        };
      })
    );

    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/dashboard/recent-activity", async (req, res) => {
  const query = GetRecentActivityQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const limit = query.data.limit ?? 20;
    const rows = await db
      .select({
        id: activityLogTable.id,
        type: activityLogTable.type,
        description: activityLogTable.description,
        entityType: activityLogTable.entityType,
        entityId: activityLogTable.entityId,
        userId: activityLogTable.userId,
        userName: usersTable.name,
        amount: activityLogTable.amount,
        status: activityLogTable.status,
        createdAt: activityLogTable.createdAt,
      })
      .from(activityLogTable)
      .leftJoin(usersTable, eq(activityLogTable.userId, usersTable.id))
      .orderBy(desc(activityLogTable.createdAt))
      .limit(limit);

    res.json(rows.map((r) => ({ ...r, amount: r.amount ? Number(r.amount) : null })));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/dashboard/pending-approvals", async (req, res) => {
  try {
    const brs = await db.select().from(budgetRequestsTable).where(eq(budgetRequestsTable.status, "pending"));
    const reallocations = await db.select().from(reallocationsTable).where(eq(reallocationsTable.status, "pending"));
    const payments = await db.select().from(paymentRequestsTable).where(eq(paymentRequestsTable.status, "pending"));

    const enrichBR = async (br: typeof budgetRequestsTable.$inferSelect) => {
      const [capex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, br.capexId));
      const [requestedBy] = await db.select().from(usersTable).where(eq(usersTable.id, br.requestedById));
      return {
        id: br.id, capexId: br.capexId, capexCode: capex?.capexCode ?? null,
        requestedById: br.requestedById, requestedByName: requestedBy?.name ?? null,
        amount: Number(br.amount), purpose: br.purpose, vendorName: br.vendorName,
        status: br.status, workflowStep: br.workflowStep,
        approvedById: br.approvedById, approvedByName: null, approvedAt: br.approvedAt,
        rejectionReason: br.rejectionReason, notes: br.notes, purchaseOrderId: br.purchaseOrderId,
        createdAt: br.createdAt, updatedAt: br.updatedAt,
      };
    };

    const enrichRealloc = async (r: typeof reallocationsTable.$inferSelect) => {
      const [fromCapex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, r.fromCapexId));
      const [toCapex] = await db.select().from(capexItemsTable).where(eq(capexItemsTable.id, r.toCapexId));
      const [requestedBy] = await db.select().from(usersTable).where(eq(usersTable.id, r.requestedById));
      return {
        id: r.id, fromCapexId: r.fromCapexId, fromCapexCode: fromCapex?.capexCode ?? null,
        toCapexId: r.toCapexId, toCapexCode: toCapex?.capexCode ?? null,
        amount: Number(r.amount), reason: r.reason, status: r.status,
        requestedById: r.requestedById, requestedByName: requestedBy?.name ?? null,
        approvedById: r.approvedById, approvedByName: null, approvedAt: r.approvedAt,
        rejectionReason: r.rejectionReason, createdAt: r.createdAt,
      };
    };

    const enrichPayment = async (pr: typeof paymentRequestsTable.$inferSelect) => {
      const [po] = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.id, pr.purchaseOrderId));
      const [requestedBy] = await db.select().from(usersTable).where(eq(usersTable.id, pr.requestedById));
      return {
        id: pr.id, purchaseOrderId: pr.purchaseOrderId, poNumber: po?.poNumber ?? null,
        amount: Number(pr.amount), swiftReference: pr.swiftReference, status: pr.status,
        requestedById: pr.requestedById, requestedByName: requestedBy?.name ?? null,
        bankDetails: pr.bankDetails, notes: pr.notes, sentAt: pr.sentAt, completedAt: pr.completedAt,
        createdAt: pr.createdAt, updatedAt: pr.updatedAt,
      };
    };

    res.json({
      budgetRequests: await Promise.all(brs.map(enrichBR)),
      reallocations: await Promise.all(reallocations.map(enrichRealloc)),
      paymentRequests: await Promise.all(payments.map(enrichPayment)),
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
