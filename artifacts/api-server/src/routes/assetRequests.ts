import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import multer from "multer";
import path from "path";
import fs from "fs";

const router = Router();

const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

// ── Cost Centers ─────────────────────────────────────────────────────────────

router.get("/cost-centers", async (req, res) => {
  try {
    const rows = await db.execute(sql`SELECT * FROM cost_centers WHERE active = TRUE ORDER BY code`);
    res.json(rows.rows);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/cost-centers", async (req, res) => {
  const { code, name } = req.body;
  if (!code || !name) return res.status(400).json({ error: "code and name required" });
  try {
    const rows = await db.execute(sql`
      INSERT INTO cost_centers (code, name) VALUES (${code}, ${name}) RETURNING *
    `);
    res.status(201).json(rows.rows[0]);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/cost-centers/:id", async (req, res) => {
  const id = Number(req.params.id);
  try {
    await db.execute(sql`UPDATE cost_centers SET active = FALSE WHERE id = ${id}`);
    res.json({ success: true });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Asset Number Requests ────────────────────────────────────────────────────

// List by capexId
router.get("/asset-requests", async (req, res) => {
  const capexId = req.query.capexId ? Number(req.query.capexId) : null;
  try {
    const rows = await db.execute(sql`
      SELECT
        ar.*,
        u.name AS submitted_by_name,
        au.name AS approved_by_name,
        ci.capex_code,
        ci.description AS capex_description,
        (SELECT COUNT(*) FROM asset_request_items WHERE request_id = ar.id) AS item_count,
        (SELECT SUM(asset_value) FROM asset_request_items WHERE request_id = ar.id) AS computed_total
      FROM asset_number_requests ar
      LEFT JOIN users u ON ar.submitted_by_id = u.id
      LEFT JOIN users au ON ar.approved_by_id = au.id
      LEFT JOIN capex_items ci ON ar.capex_id = ci.id
      ${capexId ? sql`WHERE ar.capex_id = ${capexId}` : sql``}
      ORDER BY ar.created_at DESC
    `);
    res.json(rows.rows.map((r: any) => ({
      id: r.id,
      requestNumber: r.request_number,
      capexId: r.capex_id,
      status: r.status,
      orderNumber: r.order_number,
      totalValue: r.total_value ? Number(r.total_value) : Number(r.computed_total ?? 0),
      itemCount: Number(r.item_count ?? 0),
      submittedById: r.submitted_by_id,
      submittedByName: r.submitted_by_name,
      approvedById: r.approved_by_id,
      approvedByName: r.approved_by_name,
      capexCode: r.capex_code,
      capexDescription: r.capex_description,
      cerFilePath: r.cer_file_path,
      cerOriginalName: r.cer_original_name,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get single request with items
router.get("/asset-requests/:id", async (req, res) => {
  const id = Number(req.params.id);
  try {
    const [reqRow] = (await db.execute(sql`
      SELECT
        ar.*,
        u.name AS submitted_by_name,
        au.name AS approved_by_name,
        ci.capex_code,
        ci.description AS capex_description,
        ci.project_id AS capex_project_id
      FROM asset_number_requests ar
      LEFT JOIN users u ON ar.submitted_by_id = u.id
      LEFT JOIN users au ON ar.approved_by_id = au.id
      LEFT JOIN capex_items ci ON ar.capex_id = ci.id
      WHERE ar.id = ${id}
    `)).rows;
    if (!reqRow) return res.status(404).json({ error: "Not found" });

    const items = (await db.execute(sql`
      SELECT * FROM asset_request_items WHERE request_id = ${id} ORDER BY line_number
    `)).rows;

    const r = reqRow as any;
    const totalValue = items.reduce((s: number, i: any) => s + Number(i.asset_value ?? 0), 0);
    res.json({
      id: r.id,
      requestNumber: r.request_number,
      capexId: r.capex_id,
      status: r.status,
      orderNumber: r.order_number,
      totalValue,
      requiresOrderNumber: totalValue > 500000,
      submittedById: r.submitted_by_id,
      submittedByName: r.submitted_by_name,
      approvedById: r.approved_by_id,
      approvedByName: r.approved_by_name,
      capexCode: r.capex_code,
      capexDescription: r.capex_description,
      cerFilePath: r.cer_file_path,
      cerOriginalName: r.cer_original_name,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      items: items.map((i: any) => ({
        id: i.id,
        requestId: i.request_id,
        lineNumber: i.line_number,
        assetDescription: i.asset_description,
        capexCode: i.capex_code,
        projectId: i.project_id,
        assetValue: i.asset_value ? Number(i.asset_value) : null,
        assetNumber: i.asset_number,
        costCenter: i.cost_center,
        classType: i.class_type,
        notes: i.notes,
      })),
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Create request
router.post("/asset-requests", async (req, res) => {
  const { capexId, submittedById, notes, items } = req.body;
  if (!capexId) return res.status(400).json({ error: "capexId required" });

  try {
    // Generate request number
    const year = new Date().getFullYear();
    const count = (await db.execute(
      sql`SELECT COUNT(*) FROM asset_number_requests WHERE EXTRACT(YEAR FROM created_at) = ${year}`
    )).rows[0] as any;
    const seq = String(Number(count.count) + 1).padStart(4, "0");
    const requestNumber = `ANR-${year}-${seq}`;

    const [newReq] = (await db.execute(sql`
      INSERT INTO asset_number_requests (request_number, capex_id, submitted_by_id, notes, status)
      VALUES (${requestNumber}, ${Number(capexId)}, ${submittedById ? Number(submittedById) : null}, ${notes ?? null}, 'draft')
      RETURNING *
    `)).rows;

    // Insert items
    if (items && Array.isArray(items) && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        await db.execute(sql`
          INSERT INTO asset_request_items
            (request_id, line_number, asset_description, capex_code, project_id, asset_value, cost_center, class_type, notes)
          VALUES (
            ${(newReq as any).id}, ${i + 1}, ${item.assetDescription},
            ${item.capexCode ?? null}, ${item.projectId ?? null},
            ${item.assetValue ? String(item.assetValue) : null},
            ${item.costCenter ?? null}, ${item.classType ?? null}, ${item.notes ?? null}
          )
        `);
      }
    }

    // Compute total and check 500K rule
    const totalRow = (await db.execute(sql`
      SELECT COALESCE(SUM(asset_value), 0) AS total FROM asset_request_items WHERE request_id = ${(newReq as any).id}
    `)).rows[0] as any;
    const total = Number(totalRow.total);
    await db.execute(sql`UPDATE asset_number_requests SET total_value = ${String(total)} WHERE id = ${(newReq as any).id}`);

    res.status(201).json({ ...(newReq as any), totalValue: total, requiresOrderNumber: total > 500000 });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Update request status / order number / approval
router.put("/asset-requests/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { status, orderNumber, approvedById, notes } = req.body;
  try {
    const updates: string[] = [`updated_at = NOW()`];
    if (status) updates.push(`status = '${status}'`);
    if (orderNumber !== undefined) updates.push(`order_number = ${orderNumber ? `'${orderNumber}'` : "NULL"}`);
    if (approvedById) updates.push(`approved_by_id = ${Number(approvedById)}`);
    if (notes !== undefined) updates.push(`notes = ${notes ? `'${notes.replace(/'/g, "''")}'` : "NULL"}`);

    const [row] = (await db.execute(sql`
      UPDATE asset_number_requests SET ${sql.raw(updates.join(", "))} WHERE id = ${id} RETURNING *
    `)).rows;
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Upload CER document
router.post("/asset-requests/:id/cer", upload.single("file"), async (req, res) => {
  const id = Number(req.params.id);
  if (!req.file) return res.status(400).json({ error: "No file provided" });
  try {
    await db.execute(sql`
      UPDATE asset_number_requests
      SET cer_file_path = ${req.file.filename}, cer_original_name = ${req.file.originalname}, updated_at = NOW()
      WHERE id = ${id}
    `);
    res.json({ success: true, originalName: req.file.originalname });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Download CER
router.get("/asset-requests/:id/cer", async (req, res) => {
  const id = Number(req.params.id);
  try {
    const [row] = (await db.execute(sql`
      SELECT cer_file_path, cer_original_name FROM asset_number_requests WHERE id = ${id}
    `)).rows as any[];
    if (!row?.cer_file_path) return res.status(404).json({ error: "No CER attached" });
    const filePath = path.join(uploadDir, row.cer_file_path);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: "File not found" });
    res.download(filePath, row.cer_original_name ?? "CER.pdf");
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Asset Request Items ──────────────────────────────────────────────────────

// Add item to existing request
router.post("/asset-requests/:id/items", async (req, res) => {
  const requestId = Number(req.params.id);
  const { assetDescription, capexCode, projectId, assetValue, costCenter, classType, notes } = req.body;
  if (!assetDescription) return res.status(400).json({ error: "assetDescription required" });
  try {
    const countRow = (await db.execute(sql`SELECT COUNT(*) FROM asset_request_items WHERE request_id = ${requestId}`)).rows[0] as any;
    const lineNumber = Number(countRow.count) + 1;
    const [item] = (await db.execute(sql`
      INSERT INTO asset_request_items
        (request_id, line_number, asset_description, capex_code, project_id, asset_value, cost_center, class_type, notes)
      VALUES (${requestId}, ${lineNumber}, ${assetDescription}, ${capexCode ?? null}, ${projectId ?? null},
              ${assetValue ? String(assetValue) : null}, ${costCenter ?? null}, ${classType ?? null}, ${notes ?? null})
      RETURNING *
    `)).rows;

    // Update total
    const totalRow = (await db.execute(sql`SELECT COALESCE(SUM(asset_value),0) AS total FROM asset_request_items WHERE request_id = ${requestId}`)).rows[0] as any;
    await db.execute(sql`UPDATE asset_number_requests SET total_value = ${String(Number(totalRow.total))}, updated_at = NOW() WHERE id = ${requestId}`);

    res.status(201).json({ ...(item as any), assetValue: (item as any).asset_value ? Number((item as any).asset_value) : null });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Update item (finance fills asset# / budget controller fills capexCode, projectId)
router.put("/asset-requests/:id/items/:itemId", async (req, res) => {
  const itemId = Number(req.params.itemId);
  const { assetDescription, capexCode, projectId, assetValue, assetNumber, costCenter, classType, notes } = req.body;
  try {
    const parts: string[] = [`updated_at = NOW()`];
    if (assetDescription !== undefined) parts.push(`asset_description = '${String(assetDescription).replace(/'/g, "''")}'`);
    if (capexCode !== undefined) parts.push(`capex_code = ${capexCode ? `'${capexCode}'` : "NULL"}`);
    if (projectId !== undefined) parts.push(`project_id = ${projectId ? `'${projectId}'` : "NULL"}`);
    if (assetValue !== undefined) parts.push(`asset_value = ${assetValue != null ? `'${assetValue}'` : "NULL"}`);
    if (assetNumber !== undefined) parts.push(`asset_number = ${assetNumber ? `'${assetNumber}'` : "NULL"}`);
    if (costCenter !== undefined) parts.push(`cost_center = ${costCenter ? `'${costCenter}'` : "NULL"}`);
    if (classType !== undefined) parts.push(`class_type = ${classType ? `'${classType}'` : "NULL"}`);
    if (notes !== undefined) parts.push(`notes = ${notes ? `'${notes.replace(/'/g, "''")}'` : "NULL"}`);

    const [item] = (await db.execute(sql`
      UPDATE asset_request_items SET ${sql.raw(parts.join(", "))} WHERE id = ${itemId} RETURNING *
    `)).rows;
    if (!item) return res.status(404).json({ error: "Not found" });

    // Recalculate total
    const requestId = (item as any).request_id;
    const totalRow = (await db.execute(sql`SELECT COALESCE(SUM(asset_value),0) AS total FROM asset_request_items WHERE request_id = ${requestId}`)).rows[0] as any;
    await db.execute(sql`UPDATE asset_number_requests SET total_value = ${String(Number(totalRow.total))}, updated_at = NOW() WHERE id = ${requestId}`);

    res.json({ ...(item as any), assetValue: (item as any).asset_value ? Number((item as any).asset_value) : null });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Delete item
router.delete("/asset-requests/:id/items/:itemId", async (req, res) => {
  const itemId = Number(req.params.itemId);
  const requestId = Number(req.params.id);
  try {
    await db.execute(sql`DELETE FROM asset_request_items WHERE id = ${itemId}`);
    const totalRow = (await db.execute(sql`SELECT COALESCE(SUM(asset_value),0) AS total FROM asset_request_items WHERE request_id = ${requestId}`)).rows[0] as any;
    await db.execute(sql`UPDATE asset_number_requests SET total_value = ${String(Number(totalRow.total))}, updated_at = NOW() WHERE id = ${requestId}`);
    res.json({ success: true });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
