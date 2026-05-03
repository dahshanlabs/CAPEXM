import { Router } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { db } from "@workspace/db";
import { capexItemsTable, projectsTable, forecastsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// ── Column aliases (lowercase partial match) ────────────────────────────────
// These cover your actual sheet format AND generic alternatives.
const COL_ALIASES: Record<string, string[]> = {
  capex_code:       ["capex id", "capex_id", "capexid", "capex code", "capex_code"],
  description:      ["description", "desc"],
  category:         ["asset class name", "asset class", "asset type", "asset_type"],
  segment:          ["segment"],
  strategic_direct: ["strategic/direct", "strategic direct", "strategic_direct"],
  operational_type: ["operational/non-operational", "operational type", "operational_type"],
  cost_center_code: ["cost center", "cost_center", "costcenter"],
  approved_budget:  [
    // Most specific first so they match before shorter strings
    "total investment amount",  // ← your actual sheet col 14
    "total investment",
    "total 2027", "total 2026", "total 2025", "total 2024", "total 2023",
    "fy original budget", "fy budget",
    "related budget", "original budget",
    "approved_budget",
    "budget amount",
    "budget",
    "total",                    // ← your actual sheet col 25 (fallback)
  ],
  useful_life:      ["useful life"],
  start_month:      ["capital. start month", "start month", "capitalisation month"],
  start_year:       ["capital. start year", "start year", "capitalisation year"],
  qty:              ["quantity"],
  unit_price:       ["unit price"],
  gl_account:       ["g/l account", "gl account"],
};

// Month column patterns: "JAN 2026", "FEB 2027", etc.
const MONTH_ABBR = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];

function findCol(headers: string[], aliases: string[]): number {
  for (const alias of aliases) {
    for (let i = 0; i < headers.length; i++) {
      const h = (headers[i] ?? "").toLowerCase().trim();
      if (h.includes(alias)) return i;
    }
  }
  return -1;
}

function findMonthCols(headers: string[], year: number): number[] {
  // Try "JAN 2026" style first, then positional fallback
  const result: number[] = new Array(12).fill(-1);
  MONTH_ABBR.forEach((mon, idx) => {
    const pattern = `${mon} ${year}`;
    for (let i = 0; i < headers.length; i++) {
      if ((headers[i] ?? "").toLowerCase().trim().startsWith(pattern)) {
        result[idx] = i;
        return;
      }
    }
    // Fallback: just "jan", "feb", etc.
    for (let i = 0; i < headers.length; i++) {
      if ((headers[i] ?? "").toLowerCase().trim() === mon) {
        result[idx] = i;
        return;
      }
    }
  });
  return result;
}

// Asset class code → category name
const ASSET_CLASS_MAP: Record<string, string> = {
  "2000": "Buildings",
  "3000": "Machinery & Equipment",
  "3100": "Lab Equipment",
  "5100": "Tools",
  "7000": "Buildings",  // Assets under Construction
  "buildings": "Buildings",
  "m & e": "Machinery & Equipment",
  "m&e": "Machinery & Equipment",
  "machinery": "Machinery & Equipment",
  "machinery & equipment": "Machinery & Equipment",
  "lab equipment": "Lab Equipment",
  "lab  equipment": "Lab Equipment",
  "tools": "Tools",
  "fixtures": "Fixtures & Furniture",
  "furniture": "Fixtures & Furniture",
  "assets under": "Buildings",
};

function resolveCategory(raw: string | null): string | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  for (const [key, val] of Object.entries(ASSET_CLASS_MAP)) {
    if (lower.startsWith(key) || lower === key) return val;
  }
  // If it's a numeric code not in map, return the raw value title-cased
  return raw.trim() || null;
}

// ── POST /api/import/capex-budget ──────────────────────────────────────────
router.post("/import/capex-budget", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const year = Number(req.body.year ?? new Date().getFullYear());
  if (!year || year < 2020 || year > 2100) return res.status(400).json({ error: "Invalid year" });

  let projectId = req.body.projectId ? Number(req.body.projectId) : null;
  if (!projectId) {
    const [firstProject] = await db.select({ id: projectsTable.id }).from(projectsTable).limit(1);
    projectId = firstProject?.id ?? null;
    if (!projectId) return res.status(400).json({ error: "No project found. Create a project first." });
  }

  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });

    // Prefer "All" sheet if it exists, otherwise first sheet
    const sheetName = wb.SheetNames.find((n) => n.trim().toLowerCase() === "all") ?? wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

    if (rows.length < 2) return res.status(400).json({ error: "Sheet has no data rows" });

    // Find header row (scan first 6 rows)
    let headerIdx = 0;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(6, rows.length); i++) {
      const row = rows[i].map((c: any) => String(c ?? "").toLowerCase().trim());
      const hasCapex = row.some((c: string) =>
        COL_ALIASES.capex_code.some((a) => c.includes(a)) ||
        COL_ALIASES.description.some((a) => c.includes(a)) ||
        COL_ALIASES.category.some((a) => c.includes(a))
      );
      if (hasCapex) { headerIdx = i; headers = rows[i].map((c: any) => String(c ?? "")); break; }
    }
    if (!headers.length) {
      return res.status(400).json({
        error: "Could not detect header row. Ensure the sheet has columns: Capex ID, Description, Asset class, Total Investment Amount.",
      });
    }

    const cols = Object.fromEntries(
      Object.entries(COL_ALIASES).map(([k, aliases]) => [k, findCol(headers, aliases)])
    ) as Record<string, number>;

    const monthCols = findMonthCols(headers, year);
    const detectedMonths = MONTH_ABBR.filter((_, i) => monthCols[i] >= 0).map((m) => m.toUpperCase());

    const detected: Record<string, string> = {};
    for (const [key, idx] of Object.entries(cols)) {
      if ((idx as number) >= 0) detected[key] = headers[idx as number];
    }

    if (cols.capex_code < 0) {
      return res.status(400).json({
        error: "Could not find CAPEX ID / Code column",
        detectedHeaders: headers.slice(0, 40),
        detectedColumns: detected,
      });
    }

    // Get a submitter user id for forecasts
    const submitterRows = await db.execute("SELECT id FROM users LIMIT 1" as any);
    const submitterId = (submitterRows.rows?.[0] as any)?.id ?? 1;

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

      const rawCategory = cols.category >= 0 ? String(row[cols.category] ?? "").trim() : null;
      const category = resolveCategory(rawCategory);

      const record: any = {
        capexCode,
        description,
        projectId,
        year,
        status: "active" as const,
        approvedBudget: String(budget),
        category,
      };
      if (cols.segment >= 0)          record.segment          = String(row[cols.segment] ?? "").trim() || null;
      if (cols.strategic_direct >= 0) record.strategicDirect  = String(row[cols.strategic_direct] ?? "").trim() || null;
      if (cols.operational_type >= 0) record.operationalType  = String(row[cols.operational_type] ?? "").trim() || null;
      if (cols.cost_center_code >= 0) record.costCenterCode   = String(row[cols.cost_center_code] ?? "").trim() || null;

      // Build operational_type from useful life + qty + unit price if available
      const usefulLife = cols.useful_life >= 0 ? Number(row[cols.useful_life] ?? 0) : null;
      const qty        = cols.qty >= 0 ? Number(row[cols.qty] ?? 1) : null;
      const unitPrice  = cols.unit_price >= 0 ? Number(row[cols.unit_price] ?? 0) : null;
      const glAccount  = cols.gl_account >= 0 ? String(row[cols.gl_account] ?? "").trim() : null;
      if (!record.operationalType && (usefulLife || qty || glAccount)) {
        record.operationalType = [
          glAccount ? `GL:${glAccount}` : null,
          usefulLife ? `Life:${usefulLife}y` : null,
          qty && unitPrice ? `Qty:${qty}×${unitPrice}` : null,
        ].filter(Boolean).join(" | ") || null;
      }

      try {
        const [existing] = await db.select({ id: capexItemsTable.id })
          .from(capexItemsTable)
          .where(eq(capexItemsTable.capexCode, capexCode));

        let capexDbId: number;
        if (existing) {
          await db.update(capexItemsTable)
            .set({ ...record, updatedAt: new Date() })
            .where(eq(capexItemsTable.id, existing.id));
          capexDbId = existing.id;
          updated++;
        } else {
          const [inserted] = await db.insert(capexItemsTable).values(record).returning({ id: capexItemsTable.id });
          capexDbId = inserted.id;
          imported++;
        }

        // Import monthly payment schedule into forecasts
        if (detectedMonths.length > 0) {
          const monthly = monthCols.map((colIdx) => colIdx >= 0 ? (Number(row[colIdx]) || 0) : 0);
          // Q1=Jan-Mar, Q2=Apr-Jun, Q3=Jul-Sep, Q4=Oct-Dec
          for (let q = 0; q < 4; q++) {
            const m = monthly.slice(q * 3, q * 3 + 3);
            const total = m[0] + m[1] + m[2];
            if (total === 0) continue;
            // Delete existing forecast for this capex+year+quarter, then insert fresh
            await db.delete(forecastsTable)
              .where(and(
                eq(forecastsTable.capexId, capexDbId),
                eq(forecastsTable.year, year),
                eq(forecastsTable.quarter, q + 1)
              ));
            await db.insert(forecastsTable).values({
              capexId: capexDbId,
              year,
              quarter: q + 1,
              month1: String(m[0]),
              month2: String(m[1]),
              month3: String(m[2]),
              submittedById: submitterId,
              status: "approved",
            });
          }
        }
      } catch (e: any) {
        errors.push(`Row ${i + headerIdx + 2} (${capexCode}): ${e.message}`);
      }
    }

    res.json({
      success: true,
      year,
      sheetUsed: sheetName,
      imported,
      updated,
      skipped,
      errors: errors.slice(0, 20),
      detectedColumns: detected,
      detectedMonths,
      totalRows: dataRows.length,
    });
  } catch (err: any) {
    req.log.error(err);
    res.status(500).json({ error: `Failed to parse file: ${err.message}` });
  }
});

// ── POST /api/import/capex-budget/preview ──────────────────────────────────
router.post("/import/capex-budget/preview", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const year = Number(req.query.year ?? req.body.year ?? new Date().getFullYear());

  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = wb.SheetNames.find((n) => n.trim().toLowerCase() === "all") ?? wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

    let headerIdx = 0;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(6, rows.length); i++) {
      const row = rows[i].map((c: any) => String(c ?? "").toLowerCase().trim());
      const hasCapex = Object.values(COL_ALIASES).flat().some((a) => row.some((c) => c.includes(a)));
      if (hasCapex) { headerIdx = i; headers = rows[i].map((c: any) => String(c ?? "")); break; }
    }

    const sample = rows.slice(headerIdx + 1, headerIdx + 6)
      .filter((r) => r[findCol(headers, COL_ALIASES.capex_code)])
      .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));

    const detected: Record<string, string> = {};
    for (const [key, aliases] of Object.entries(COL_ALIASES)) {
      const idx = findCol(headers, aliases);
      if (idx >= 0) detected[key] = headers[idx];
    }
    const detectedMonths = findMonthCols(headers, year)
      .map((colIdx, i) => colIdx >= 0 ? MONTH_ABBR[i].toUpperCase() : null)
      .filter(Boolean);

    res.json({
      sheetNames: wb.SheetNames,
      sheetUsed: sheetName,
      headers,
      headerRow: headerIdx,
      sample,
      detected,
      detectedMonths,
      totalRows: rows.length - headerIdx - 1,
    });
  } catch (err: any) {
    res.status(500).json({ error: `Failed to parse file: ${err.message}` });
  }
});

export default router;
