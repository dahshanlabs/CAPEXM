# CAPEX & OPEX Management Platform

## Overview

Full-stack budget management platform for tracking CAPEX & OPEX across projects, with approval workflows, PO/payment tracking, quarterly forecasting, asset number request management, role-based access control, and Excel budget sheet import.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite + Tailwind + shadcn UI + TanStack Query + wouter
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec → React Query hooks)
- **Charts**: Recharts
- **Build**: esbuild (CJS bundle)
- **File uploads**: multer v2
- **Excel parsing**: xlsx (api-server)

## GitHub Repository

Target repo: https://github.com/dahshanlabs/CAPEXM
To push: add GITHUB_TOKEN secret, then set remote:
```
git remote add github https://$GITHUB_TOKEN@github.com/dahshanlabs/CAPEXM.git
git push -u github main
```

## Local / Self-Hosting

See `SELF_HOSTING.md` for full instructions.
- `docker-compose.yml` — runs Postgres + API + frontend via Docker
- `artifacts/api-server/Dockerfile` — API server container
- `artifacts/capex-app/Dockerfile` — frontend static serve container
- `.env.example` — all required environment variables with defaults

## Artifacts

| Artifact | Port | Preview Path | Description |
|---|---|---|---|
| `capex-app` | 21191 | `/` | React frontend |
| `api-server` | 8080 | `/api` | Express REST API |

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Database Schema (lib/db/src/schema/)

13 tables:
- `users` — roles: budget_controller, owner, view_only, department (enum user_role); has department column
- `projects` — top-level project hierarchy
- `capex_items` — CAPEX lines with parent/child support. Columns include: segment, strategic_direct, operational_type, cost_center_code (added via ALTER TABLE)
- `budget_requests` — budget approval workflow (pending → approved/rejected)
- `reallocations` — budget transfers between CAPEX lines
- `purchase_orders` — committed POs (draft → committed → partially_paid → paid → cancelled)
- `payment_requests` — payment tracking with SWIFT references
- `forecasts` — quarterly forecasts with monthly breakdown (month1, month2, month3)
- `attachments` — file attachments per CAPEX line / cycle
- `activity_log` — audit trail of all actions
- `po_assets` — asset register: capexId (NOT NULL), poId (nullable), per-asset tracking
- `cost_centers` — 39 real cost centers from spreadsheet (code + name, active flag). CC dropdown source
- `asset_number_requests` — ANR-YYYY-NNNN formatted requests; status: draft/submitted/approved/assets_issued; >$500K triggers order_number requirement; cer_file_path for CER upload
- `asset_request_items` — rows within each request: asset_description, capex_code, project_id, asset_value, asset_number (filled by finance), cost_center (FK to cost_centers code), class_type (Select dropdown: Buildings/Fixtures & Furniture/Lab Equipment/Machinery & Equipment/Tools)

## CAPEX Asset Types (category field)

Five canonical values used in dropdowns and filtering:
- Buildings
- Fixtures & Furniture
- Lab Equipment
- Machinery & Equipment
- Tools

Department users are filtered by matching `user.department` to `capex_item.category`:
- QC Department user → department = "Lab Equipment"
- Production Dept user → department = "Machinery & Equipment"

## Cost Centers

39 real cost centers loaded from user's spreadsheet (codes 2321101–2370001).
Key codes:
- 2324400 — Q.C DEPARTMENT (used for QC capex items)
- 2360001 — COMMON OPERATION (used for Production capex items)

## API Routes (artifacts/api-server/src/routes/)

### Core Routes
- `GET/POST /api/users` — user management (includes department field)
- `GET/POST /api/projects` — project CRUD
- `GET/POST /api/capex-items` — CAPEX line management; returns segment, strategicDirect, operationalType, costCenterCode
- `GET/POST /api/budget-requests` — budget request workflow
- `GET/POST /api/reallocations` — reallocation requests
- `GET/POST /api/purchase-orders` — PO tracking
- `GET/POST /api/payment-requests` — payment tracking
- `GET/POST /api/forecasts` — quarterly forecasts
- `GET /api/forecasts/quarterly-report` — aggregated quarterly report (defined BEFORE /:id)
- `GET /api/dashboard/summary` — KPI summary by year
- `GET /api/dashboard/budget-by-project` — project budget breakdown
- `GET /api/dashboard/recent-activity` — activity feed
- `GET /api/dashboard/pending-approvals` — all pending items

### Import Routes (artifacts/api-server/src/routes/importBudget.ts)
- `POST /api/import/capex-budget` — upload .xlsx/.xls/.csv; body: file, year, projectId (optional); auto-detects columns; inserts new / updates existing CAPEX lines
- `POST /api/import/capex-budget/preview` — returns detected columns, sample rows, totalRows without importing

### Asset Request Routes (artifacts/api-server/src/routes/assetRequests.ts)
- `GET /api/cost-centers` — list active cost centers
- `POST /api/cost-centers` — add cost center
- `DELETE /api/cost-centers/:id` — deactivate cost center
- `GET /api/asset-requests?capexId=X` — list requests for a CAPEX line
- `GET /api/asset-requests/:id` — single request with items (camelCase response)
- `POST /api/asset-requests` — create request with items array
- `PUT /api/asset-requests/:id` — update status, orderNumber, approvedById
- `POST /api/asset-requests/:id/cer` — upload CER document (multer)
- `GET /api/asset-requests/:id/cer` — download CER document
- `POST /api/asset-requests/:id/items` — add item to existing request
- `PUT /api/asset-requests/:id/items/:itemId` — finance fills asset#; budget controller fills capexCode/projectId
- `DELETE /api/asset-requests/:id/items/:itemId` — remove item

### PO Assets
- `GET/POST /api/po-assets` — supports `?capexId=` query
- `DELETE /api/po-assets/:id`
- Uploads stored in `artifacts/api-server/uploads/`

## Frontend Pages (artifacts/capex-app/src/pages/)

- `/` — Dashboard (KPIs, budget bars, activity feed)
- `/projects` — Project list with budget bars
- `/projects/:id` — Project detail with CAPEX hierarchy
- `/capex` — All CAPEX items (parent/child indented)
- `/capex/:id` — CAPEX detail: **Asset Requests tab (default)**, Assets tab, Budget Requests, POs, Forecasts, Sub-lines, Attachments
- `/budget-requests` — Budget request list + search/filter
- `/budget-requests/new` — New budget request form
- `/budget-requests/:id` — Detail + approve/reject with 5-step workflow banner
- `/reallocations` — Reallocation list
- `/reallocations/new` — New reallocation form
- `/reallocations/:id` — Detail + approve/reject
- `/purchase-orders` — PO list + search/filter by status
- `/purchase-orders/new` — New PO form
- `/purchase-orders/:id` — PO detail + 5-step workflow banner
- `/payment-requests` — Payment list
- `/payment-requests/:id` — Payment detail + SWIFT reference update
- `/forecasts` — Quarterly forecast list with actual month names (Q2 → Apr/May/Jun)
- `/forecasts/new` — Submit forecast; quarter dropdown shows real month names; defaults to remaining quarters
- `/forecasts/report` — Full year report with 12-month bar chart, remaining months highlighted
- `/approvals` — Unified approval queue (BRs + reallocations + payments)
- `/import` — **Excel budget sheet import** (admin only; drag-drop .xlsx upload, year selector, column detection, preview before import)
- `/users` — User management (CRUD)

## Role-Based Access Control

User roles stored in PostgreSQL enum `user_role`:
- `owner` / `budget_controller` — full access, all tabs visible, budget values shown
- `finance` — can fill in asset numbers, approve/issue asset requests
- `view_only` — read-only
- `department` — restricted view: only sees "Budget Lines" in sidebar; CAPEX detail shows only Asset Requests tab (no budget values, no CAPEX code in header); can submit asset number requests

### Active User Context
- `artifacts/capex-app/src/context/user-context.tsx` — `UserProvider` + `useActiveUser()` hook
- Active user stored in `localStorage` under key `capex_active_user`
- Sidebar has "Viewing as" user selector dropdown — switch users to test different role views

## Asset Number Request Workflow

1. Department (or budget controller) opens a CAPEX detail page → Asset Requests tab
2. Clicks "New Request" → fills in multi-row table: Asset Description, CAPEX Code (auto-filled), Project ID (auto-filled), Asset Value, Cost Center (dropdown from 39 real cost centers), Class (Select: Buildings/Fixtures & Furniture/Lab Equipment/Machinery & Equipment/Tools)
3. If total > $500,000 → amber warning shown; Finance must provide Order# before approval
4. CER document can be attached (PDF/image upload)
5. Finance user views the request → fills in Asset# per row (click to edit inline)
6. Finance approves (→ "approved") then marks assets issued (→ "assets_issued")
7. Request # format: `ANR-YYYY-NNNN` (auto-generated)

## Excel Budget Sheet Import

- Admin navigates to `/import` ("Import Budget" in sidebar)
- Select fiscal year and optional project assignment
- Drag-drop or browse for .xlsx/.xls/.csv file
- System auto-detects header row and maps columns using alias matching:
  - Required: "Capex ID" / "CAPEX Code"
  - Auto-mapped: Description, Asset Type/Asset class Name, Segment, Strategic/Direct, Operational/Non-Operational, Cost Center, budget column (e.g. "Total 2026 FY Original Budget")
- Preview shows detected columns + first 5 rows before committing
- Import upserts: existing capex_code → UPDATE, new code → INSERT
- Returns count of imported / updated / skipped / errors

## Procurement Workflow Order

5-step banner on PO detail and BR detail pages:
**CAPEX Code → Asset Numbers → PR# → PO → Payment**

## Forecasting

- Forecasts are submitted per quarter per CAPEX line
- Quarter dropdown shows actual month names: Q1 (Jan–Mar), Q2 (Apr–Jun), Q3 (Jul–Sep), Q4 (Oct–Dec)
- Submit form defaults to current quarter; shows remaining quarters of the year
- Full year report shows 12-month bar chart with remaining months highlighted in primary color
- Past quarters shown with reduced opacity; current quarter highlighted

## Important Notes

- Monetary fields stored as PostgreSQL `numeric` strings; routes convert with `Number()` in responses
- `forecasts` router defines `/forecasts/quarterly-report` BEFORE `/forecasts/:id` to avoid route collision
- Frontend uses `wouter` for routing; `<Link>` renders `<a>` directly — never wrap in another `<a>`
- All API hooks from `@workspace/api-client-react` are generated via Orval codegen; new endpoints (asset-requests, cost-centers, import) use direct `fetch` + `useQuery`/`useMutation`
- `api-zod` index.ts exports only `export * from "./generated/api"` — NOT `./generated/types`
- `BASE = import.meta.env.BASE_URL.replace(/\/$/, "")` pattern used for direct fetch calls in frontend
- New API routes return camelCase responses (manually mapped from snake_case SQL results)
- `SelectItem` values must never be empty strings (Radix Select constraint) — use sentinel like `"__auto__"`

## Seed Data

Database seeded with realistic FY2026 data:
- 7 users: 2 budget controllers (Finance), 2 owners (IT/Operations), 1 view_only (Procurement), 2 department users (QC dept → "Lab Equipment", Production → "Machinery & Equipment")
- 39 cost centers from real spreadsheet (codes 2321101–2370001)
- 3 projects (IT Infrastructure, Office Renovation, ERP Migration)
- 8 CAPEX lines (including parent/child hierarchy); categories aligned to 5 asset types
- 5 purchase orders (Dell, Cisco, Microsoft, BuildRight, Herman Miller)
- 3 payment requests (1 pending)
- 3 budget requests (1 approved, 2 pending)
- 2 reallocations (1 approved, 1 pending)
- 5 quarterly forecasts
- 12 activity log entries
