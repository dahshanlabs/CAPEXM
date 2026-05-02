import { Router } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { db } from "@workspace/db";
import { capexItemsTable, projectsTable } from "@workspace/db";
import { sql, eq } from "drizzle-orm";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// Column name aliases (lowercase partial match)
const COL_ALIASES: Record<string, string[]> = {
  capex_code:       ["capex id", "capex_id", "capexid", "capex code", "capex_code"],
  description:      ["description", "desc"],
  category:         ["asset class name", "asset type", "asset_type", "asset class"],
  segment:          ["segment"],
  strategic_direct: ["strategic/direct", "strategic direct", "strategic_direct"],
  operational_type: ["operational/non-operational", "operational", "operational_type"],
  cost_center_code: ["cost center", "cost_center", "costcenter", "cc"],
  approved_budget:  ["total 2025", "total 2026", "total 2027", "related budget",
                     "original budget", "budget", "approved_budget", "fy original budget"],
  year_col:         ["year"],
};

function findCol(headers: string[], aliases: string[]): number {
  for (let i = 0; i < headers.length; i++) {
    const h = (headers[i] ?? "").toLowerCase().trim();
    if (aliases.some((a) => h.includes(a))) return i;
  }
  return -1;
}

router.post("/import/capex-budget", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const year = Number(req.body.year ?? new Date().getFullYear());
  if (!year || year < 2020 || year > 2100) return res.status(400).json({ error: "Invalid year" });

  // Get or create a default project for the year
  let projectId = req.body.projectId ? Number(req.body.projectId) : null;
  if (!projectId) {
    const [firstProject] = await db.select({ id: projectsTable.id }).from(projectsTable).limit(1);
    projectId = firstProject?.id ?? null;
    if (!projectId) return res.status(400).json({ error: "No project found. Create a project first." });
  }

  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

    if (rows.length < 2) return res.status(400).json({ error: "Sheet has no data rows" });

    // Find header row (first row that has a Capex ID or Description column)
    let headerIdx = 0;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(5, rows.length); i++) {
      const row = rows[i].map((c: any) => String(c ?? "").toLowerCase().trim());
      const hasCapex = row.some((c: string) =>
        COL_ALIASES.capex_code.some((a) => c.includes(a)) ||
        COL_ALIASES.description.some((a) => c.includes(a)) ||
        COL_ALIASES.category.some((a) => c.includes(a)) ||
        COL_ALIASES.approved_budget.some((a) => c.includes(a))
      );
      if (hasCapex) { headerIdx = i; headers = rows[i].map((c: any) => String(c ?? "")); break; }
    }
    if (!headers.length) return res.status(400).json({ error: "Could not detect header row. Ensure the sheet has Capex ID, Description, Asset Type, and Budget columns." });

    const cols = {
      capex_code:       findCol(headers, COL_ALIASES.capex_code),
      description:      findCol(headers, COL_ALIASES.description),
      category:         findCol(headers, COL_ALIASES.category),
      segment:          findCol(headers, COL_ALIASES.segment),
      strategic_direct: findCol(headers, COL_ALIASES.strategic_direct),
      operational_type: findCol(headers, COL_ALIASES.operational_type),
      cost_center_code: findCol(headers, COL_ALIASES.cost_center_code),
      approved_budget:  findCol(headers, COL_ALIASES.approved_budget),
    };

    const detected: Record<string, string> = {};
    for (const [key, idx] of Object.entries(cols)) {
      if (idx >= 0) detected[key] = headers[idx];
    }

    if (cols.capex_code < 0) return res.status(400).json({
      error: "Could not find CAPEX ID / Code column",
      detectedHeaders: headers,
      detectedColumns: detected,
    });

    let imported = 0, updated = 0, skipped = 0;
    const errors: string[] = [];
    const dataRows = rows.slice(headerIdx + 1);

    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      const capexCode = String(row[cols.capex_code] ?? "").trim();
      if (!capexCode) { skipped++; continue; }

      const description = cols.description >= 0 ? String(row[cols.description] ?? "").trim() : capexCode;
      if (!description) { skipped++; continue; }

      const budgetRaw = cols.approved_budget >= 0 ? row[cols.approved_budget] : null;
      const budget = budgetRaw !== null && budgetRaw !== "" ? Number(budgetRaw) : 0;
      if (isNaN(budget)) { errors.push(`Row ${i + headerIdx + 2}: invalid budget "${budgetRaw}"`); continue; }

      const record: any = {
        capexCode,
        description,
        projectId,
        year,
        status: "active" as const,
        approvedBudget: String(budget),
      };
      if (cols.category >= 0)         record.category         = String(row[cols.category] ?? "").trim() || null;
      if (cols.segment >= 0)          record.segment          = String(row[cols.segment] ?? "").trim() || null;
      if (cols.strategic_direct >= 0) record.strategicDirect  = String(row[cols.strategic_direct] ?? "").trim() || null;
      if (cols.operational_type >= 0) record.operationalType  = String(row[cols.operational_type] ?? "").trim() || null;
      if (cols.cost_center_code >= 0) record.costCenterCode   = String(row[cols.cost_center_code] ?? "").trim() || null;

      try {
        const [existing] = await db.select({ id: capexItemsTable.id })
          .from(capexItemsTable)
          .where(eq(capexItemsTable.capexCode, capexCode));

        if (existing) {
          await db.update(capexItemsTable)
            .set({ ...record, updatedAt: new Date() })
            .where(eq(capexItemsTable.id, existing.id));
          updated++;
        } else {
          await db.insert(capexItemsTable).values(record);
          imported++;
        }
      } catch (e: any) {
        errors.push(`Row ${i + headerIdx + 2} (${capexCode}): ${e.message}`);
      }
    }

    res.json({
      success: true,
      year,
      imported,
      updated,
      skipped,
      errors: errors.slice(0, 20),
      detectedColumns: detected,
      totalRows: dataRows.length,
    });
  } catch (err: any) {
    req.log.error(err);
    res.status(500).json({ error: `Failed to parse file: ${err.message}` });
  }
});

// Preview columns only (no import)
router.post("/import/capex-budget/preview", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

    let headerIdx = 0;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(5, rows.length); i++) {
      const row = rows[i].map((c: any) => String(c ?? "").toLowerCase().trim());
      const hasCapex = Object.values(COL_ALIASES).flat().some((a) => row.some((c) => c.includes(a)));
      if (hasCapex) { headerIdx = i; headers = rows[i].map((c: any) => String(c ?? "")); break; }
    }

    const sample = rows.slice(headerIdx + 1, headerIdx + 6).map((r) =>
      Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""]))
    );

    const detected: Record<string, string> = {};
    for (const [key, aliases] of Object.entries(COL_ALIASES)) {
      const idx = findCol(headers, aliases);
      if (idx >= 0) detected[key] = headers[idx];
    }

    res.json({ sheetNames: wb.SheetNames, headers, headerRow: headerIdx, sample, detected, totalRows: rows.length - headerIdx - 1 });
  } catch (err: any) {
    res.status(500).json({ error: `Failed to parse file: ${err.message}` });
  }
});

export default router;
