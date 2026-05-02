import { Router } from "express";
import { db } from "@workspace/db";
import { projectsTable, usersTable, capexItemsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreateProjectBody,
  UpdateProjectBody,
  GetProjectParams,
  UpdateProjectParams,
  DeleteProjectParams,
  ListProjectsQueryParams,
  GetProjectCapexItemsParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/projects", async (req, res) => {
  const query = ListProjectsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const conditions = [];
    if (query.data.year) conditions.push(eq(projectsTable.year, query.data.year));

    const rows = await db
      .select({
        id: projectsTable.id,
        projectCode: projectsTable.projectCode,
        name: projectsTable.name,
        description: projectsTable.description,
        department: projectsTable.department,
        year: projectsTable.year,
        status: projectsTable.status,
        ownerId: projectsTable.ownerId,
        ownerName: usersTable.name,
        createdAt: projectsTable.createdAt,
        totalBudget: sql<number>`COALESCE(SUM(${capexItemsTable.approvedBudget}), 0)`,
      })
      .from(projectsTable)
      .leftJoin(usersTable, eq(projectsTable.ownerId, usersTable.id))
      .leftJoin(capexItemsTable, eq(capexItemsTable.projectId, projectsTable.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .groupBy(projectsTable.id, usersTable.name)
      .orderBy(projectsTable.createdAt);

    res.json(rows);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/projects", async (req, res) => {
  const body = CreateProjectBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [project] = await db.insert(projectsTable).values(body.data).returning();
    res.status(201).json({ ...project, ownerName: null, totalBudget: 0 });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/projects/:id", async (req, res) => {
  const params = GetProjectParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [row] = await db
      .select({
        id: projectsTable.id,
        projectCode: projectsTable.projectCode,
        name: projectsTable.name,
        description: projectsTable.description,
        department: projectsTable.department,
        year: projectsTable.year,
        status: projectsTable.status,
        ownerId: projectsTable.ownerId,
        ownerName: usersTable.name,
        createdAt: projectsTable.createdAt,
        totalBudget: sql<number>`COALESCE(SUM(${capexItemsTable.approvedBudget}), 0)`,
      })
      .from(projectsTable)
      .leftJoin(usersTable, eq(projectsTable.ownerId, usersTable.id))
      .leftJoin(capexItemsTable, eq(capexItemsTable.projectId, projectsTable.id))
      .where(eq(projectsTable.id, params.data.id))
      .groupBy(projectsTable.id, usersTable.name);

    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/projects/:id", async (req, res) => {
  const params = UpdateProjectParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateProjectBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [project] = await db.update(projectsTable).set({ ...body.data, updatedAt: new Date() }).where(eq(projectsTable.id, params.data.id)).returning();
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json({ ...project, ownerName: null, totalBudget: 0 });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/projects/:id", async (req, res) => {
  const params = DeleteProjectParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    await db.delete(projectsTable).where(eq(projectsTable.id, params.data.id));
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/projects/:id/capex-items", async (req, res) => {
  const params = GetProjectCapexItemsParams.safeParse({ id: Number(req.params.id) });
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
        approvedBudget: capexItemsTable.approvedBudget,
        year: capexItemsTable.year,
        status: capexItemsTable.status,
        ownerId: capexItemsTable.ownerId,
        ownerName: usersTable.name,
        createdAt: capexItemsTable.createdAt,
      })
      .from(capexItemsTable)
      .leftJoin(projectsTable, eq(capexItemsTable.projectId, projectsTable.id))
      .leftJoin(usersTable, eq(capexItemsTable.ownerId, usersTable.id))
      .where(eq(capexItemsTable.projectId, params.data.id))
      .orderBy(capexItemsTable.capexCode);

    const result = rows.map((r) => ({
      ...r,
      committedAmount: 0,
      paidAmount: 0,
      remainingBudget: Number(r.approvedBudget),
    }));
    res.json(result);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
