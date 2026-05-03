import { readFileSync } from "fs";
import { resolve } from "path";
import pg from "pg";

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const { Client } = pg;

const ASSET_CLASS_MAP: Record<string, string> = {
  "2000": "Buildings",
  "3000": "Machinery & Equipment",
  "3100": "Lab Equipment",
  "5100": "Tools",
  "7000": "Buildings", // Assets under Construction → Buildings category
};

const MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"] as const;

async function run() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log("Connected to DB");

  // Read Excel
  const wb = XLSX.readFile(resolve("../attached_assets/2026_CAPEX_final__1777804248141.xlsx"));
  const ws = wb.Sheets["All"];
  const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  const dataRows = rows.slice(3).filter((r: any[]) => r[10]); // has Capex ID
  console.log(`Found ${dataRows.length} CAPEX items`);

  // ── 1. Clear existing data (cascade order) ──────────────────────────────
  console.log("Clearing demo data...");
  await client.query("DELETE FROM activity_log");
  await client.query("DELETE FROM payment_requests");
  await client.query("DELETE FROM purchase_orders");
  await client.query("DELETE FROM forecasts");
  await client.query("DELETE FROM reallocations");
  await client.query("DELETE FROM budget_requests");
  await client.query("DELETE FROM capex_items");
  await client.query("DELETE FROM projects");
  console.log("Demo data cleared");

  // ── 2. Build project groups (one project per cost center) ────────────────
  const ccMap = new Map<string, { code: string; name: string; dept: string }>();
  for (const r of dataRows) {
    const ccCode = String(r[0]).trim();
    const ccName = String(r[1]).trim();
    if (!ccMap.has(ccCode)) {
      // Derive a clean project code from cost center
      ccMap.set(ccCode, {
        code: `PRJ-2026-${ccCode}`,
        name: toTitleCase(ccName),
        dept: toDept(ccName),
      });
    }
  }

  // Insert projects and collect id map
  const projectIdMap = new Map<string, number>(); // ccCode → db project id
  for (const [ccCode, proj] of ccMap) {
    const res = await client.query(
      `INSERT INTO projects (project_code, name, description, department, year, status)
       VALUES ($1, $2, $3, $4, $5, 'active') RETURNING id`,
      [proj.code, proj.name, `FY2026 CAPEX budget for ${proj.name}`, proj.dept, 2026]
    );
    projectIdMap.set(ccCode, res.rows[0].id);
    console.log(`  Project created: ${proj.code} — ${proj.name}`);
  }

  // ── 3. Insert CAPEX items ────────────────────────────────────────────────
  const capexIdMap = new Map<string, number>(); // capexCode → db id
  for (const r of dataRows) {
    const ccCode   = String(r[0]).trim();
    const assetCls = String(r[5]).trim();
    const capexCode = String(r[10]).trim();
    const description = String(r[11]).trim();
    const projectDbId = projectIdMap.get(ccCode)!;
    const category = ASSET_CLASS_MAP[assetCls] ?? "Buildings";
    const strategicDirect = String(r[9]).trim() || "Direct";
    const totalBudget = Number(r[25]) || 0;
    const glAccount = String(r[7]).trim();
    const usefulLife = Number(r[18]) || 0;
    const startMonth = Number(r[16]) || 0;
    const startYear = Number(r[17]) || 2026;
    const qty = Number(r[21]) || 1;
    const unitPrice = Number(r[22]) || 0;

    const res = await client.query(
      `INSERT INTO capex_items
         (capex_code, project_id, description, category, strategic_direct,
          cost_center_code, approved_budget, year, status,
          operational_type, segment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10)
       RETURNING id`,
      [
        capexCode,
        projectDbId,
        description,
        category,
        strategicDirect,
        ccCode,
        totalBudget,
        2026,
        `GL:${glAccount} | Life:${usefulLife}y | Qty:${qty} × SAR${unitPrice.toLocaleString()}`,
        `Start: ${startMonth}/${startYear}`,
      ]
    );
    capexIdMap.set(capexCode, res.rows[0].id);
    console.log(`  CAPEX item: ${capexCode} — ${description.substring(0, 50)}`);
  }

  // ── 4. Insert monthly forecasts (4 quarters × 3 months each) ────────────
  // Need a user for submitted_by_id — grab first user
  const userRes = await client.query("SELECT id FROM users LIMIT 1");
  const userId = userRes.rows[0]?.id ?? 1;

  let forecastCount = 0;
  for (const r of dataRows) {
    const capexCode = String(r[10]).trim();
    const capexDbId = capexIdMap.get(capexCode);
    if (!capexDbId) continue;

    const monthly = [26,27,28,29,30,31,32,33,34,35,36,37].map((col) => Number(r[col]) || 0);
    // Q1: Jan Feb Mar, Q2: Apr May Jun, Q3: Jul Aug Sep, Q4: Oct Nov Dec
    const quarters = [
      { q: 1, m: monthly.slice(0,3) },
      { q: 2, m: monthly.slice(3,6) },
      { q: 3, m: monthly.slice(6,9) },
      { q: 4, m: monthly.slice(9,12) },
    ];

    for (const { q, m } of quarters) {
      const total = m[0] + m[1] + m[2];
      if (total === 0) continue; // skip empty quarters
      await client.query(
        `INSERT INTO forecasts (capex_id, year, quarter, month1, month2, month3, submitted_by_id, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'approved')`,
        [capexDbId, 2026, q, m[0], m[1], m[2], userId]
      );
      forecastCount++;
    }
  }
  console.log(`  ${forecastCount} forecast entries created`);

  // ── 5. Summary ─────────────────────────────────────────────────────────
  const summary = await client.query(`
    SELECT
      (SELECT COUNT(*) FROM projects WHERE year=2026) as projects,
      (SELECT COUNT(*) FROM capex_items WHERE year=2026) as items,
      (SELECT SUM(approved_budget::numeric) FROM capex_items WHERE year=2026) as total,
      (SELECT COUNT(*) FROM forecasts WHERE year=2026) as forecasts
  `);
  const s = summary.rows[0];
  console.log(`\n✅ Import complete!`);
  console.log(`   Projects : ${s.projects}`);
  console.log(`   Items    : ${s.items}`);
  console.log(`   Total    : SAR ${Number(s.total).toLocaleString()}`);
  console.log(`   Forecasts: ${s.forecasts}`);

  await client.end();
}

function toTitleCase(s: string) {
  return s.replace(/\b\w/g, c => c.toUpperCase());
}

function toDept(ccName: string): string {
  const n = ccName.toLowerCase();
  if (n.includes("r&d")) return "R&D";
  if (n.includes("q.c") || n.includes("qc")) return "QC";
  if (n.includes("mainten")) return "Maintenance";
  if (n.includes("warehouse")) return "Warehouse";
  if (n.includes("calibr")) return "Calibration";
  if (n.includes("tableting")) return "Production";
  if (n.includes("powdering") || n.includes("filling") || n.includes("coating") || n.includes("encapsula")) return "Production";
  if (n.includes("gf") || n.includes("g.f")) return "Production";
  return "Operations";
}

run().catch((e) => { console.error(e); process.exit(1); });
