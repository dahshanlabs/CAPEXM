import { Router } from "express";
import { db } from "@workspace/db";
import { poAssetsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();

// List – supports ?capexId=X and/or ?poId=X
router.get("/po-assets", async (req, res) => {
  const capexId = req.query.capexId ? Number(req.query.capexId) : undefined;
  const poId = req.query.poId ? Number(req.query.poId) : undefined;

  let condition;
  if (capexId && poId) {
    condition = and(eq(poAssetsTable.capexId, capexId), eq(poAssetsTable.poId, poId));
  } else if (capexId) {
    condition = eq(poAssetsTable.capexId, capexId);
  } else if (poId) {
    condition = eq(poAssetsTable.poId, poId);
  }

  try {
    const rows = await db
      .select()
      .from(poAssetsTable)
      .where(condition)
      .orderBy(poAssetsTable.assetNumber);
    res.json(rows.map((r) => ({ ...r, unitCost: r.unitCost ? Number(r.unitCost) : null })));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Create – capexId required, poId optional
router.post("/po-assets", async (req, res) => {
  const {
    capexId, poId, budgetRequestId,
    assetNumber, description, serialNumber, assetTag,
    location, unitCost, condition, receivedAt, notes,
  } = req.body;

  if (!capexId || !assetNumber || !description) {
    return res.status(400).json({ error: "capexId, assetNumber, and description are required" });
  }

  try {
    const [asset] = await db.insert(poAssetsTable).values({
      capexId: Number(capexId),
      poId: poId ? Number(poId) : null,
      budgetRequestId: budgetRequestId ? Number(budgetRequestId) : null,
      assetNumber,
      description,
      serialNumber: serialNumber || null,
      assetTag: assetTag || null,
      location: location || null,
      unitCost: unitCost != null ? String(unitCost) : null,
      condition: condition || "new",
      receivedAt: receivedAt ? new Date(receivedAt) : null,
      notes: notes || null,
    }).returning();
    res.status(201).json({ ...asset, unitCost: asset.unitCost ? Number(asset.unitCost) : null });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Update
router.put("/po-assets/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const {
    assetNumber, description, serialNumber, assetTag,
    location, unitCost, condition, receivedAt, notes, poId, budgetRequestId,
  } = req.body;

  try {
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (assetNumber !== undefined) updateData.assetNumber = assetNumber;
    if (description !== undefined) updateData.description = description;
    if (serialNumber !== undefined) updateData.serialNumber = serialNumber;
    if (assetTag !== undefined) updateData.assetTag = assetTag;
    if (location !== undefined) updateData.location = location;
    if (unitCost !== undefined) updateData.unitCost = unitCost != null ? String(unitCost) : null;
    if (condition !== undefined) updateData.condition = condition;
    if (receivedAt !== undefined) updateData.receivedAt = receivedAt ? new Date(receivedAt) : null;
    if (notes !== undefined) updateData.notes = notes;
    if (poId !== undefined) updateData.poId = poId ? Number(poId) : null;
    if (budgetRequestId !== undefined) updateData.budgetRequestId = budgetRequestId ? Number(budgetRequestId) : null;

    const [asset] = await db.update(poAssetsTable).set(updateData).where(eq(poAssetsTable.id, id)).returning();
    if (!asset) return res.status(404).json({ error: "Not found" });
    res.json({ ...asset, unitCost: asset.unitCost ? Number(asset.unitCost) : null });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Delete
router.delete("/po-assets/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  try {
    await db.delete(poAssetsTable).where(eq(poAssetsTable.id, id));
    res.json({ success: true });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
