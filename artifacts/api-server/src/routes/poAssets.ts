import { Router } from "express";
import { db } from "@workspace/db";
import { poAssetsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/po-assets", async (req, res) => {
  const poId = req.query.poId ? Number(req.query.poId) : undefined;
  try {
    const rows = await db
      .select()
      .from(poAssetsTable)
      .where(poId ? eq(poAssetsTable.poId, poId) : undefined)
      .orderBy(poAssetsTable.assetNumber);
    res.json(rows.map((r) => ({ ...r, unitCost: r.unitCost ? Number(r.unitCost) : null })));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/po-assets", async (req, res) => {
  const { poId, assetNumber, description, serialNumber, assetTag, location, unitCost, condition, receivedAt, notes } = req.body;
  if (!poId || !assetNumber || !description) {
    return res.status(400).json({ error: "poId, assetNumber, and description are required" });
  }
  try {
    const [asset] = await db.insert(poAssetsTable).values({
      poId: Number(poId),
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

router.put("/po-assets/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const { assetNumber, description, serialNumber, assetTag, location, unitCost, condition, receivedAt, notes } = req.body;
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

    const [asset] = await db.update(poAssetsTable).set(updateData).where(eq(poAssetsTable.id, id)).returning();
    if (!asset) return res.status(404).json({ error: "Not found" });
    res.json({ ...asset, unitCost: asset.unitCost ? Number(asset.unitCost) : null });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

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
