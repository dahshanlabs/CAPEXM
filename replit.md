# CAPEX & OPEX Management Platform

## Overview

Full-stack budget management platform for tracking CAPEX & OPEX across projects, with approval workflows, PO/payment tracking, quarterly forecasting, and role-based access.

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

10 tables:
- `users` — roles: budget_controller, owner, view_only
- `projects` — top-level project hierarchy
- `capex_items` — CAPEX lines with parent/child support (via `parent_capex_id`)
- `budget_requests` — budget approval workflow (pending → approved/rejected)
- `reallocations` — budget transfers between CAPEX lines
- `purchase_orders` — committed POs (draft → committed → partially_paid → paid → cancelled)
- `payment_requests` — payment tracking with SWIFT references
- `forecasts` — quarterly forecasts with monthly breakdown (month1, month2, month3)
- `attachments` — file attachments per CAPEX line / cycle
- `activity_log` — audit trail of all actions

## API Routes (artifacts/api-server/src/routes/)

- `GET/POST /api/users` — user management
- `GET/POST /api/projects` — project CRUD
- `GET/POST /api/capex-items` — CAPEX line management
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

## Frontend Pages (artifacts/capex-app/src/pages/)

- `/` — Dashboard (KPIs, budget bars, activity feed)
- `/projects` — Project list with budget bars
- `/projects/:id` — Project detail with CAPEX hierarchy
- `/capex` — All CAPEX items (parent/child indented)
- `/capex/:id` — CAPEX detail (POs, budget requests, forecasts tabs)
- `/budget-requests` — Budget request list + search/filter
- `/budget-requests/new` — New budget request form
- `/budget-requests/:id` — Detail + approve/reject with approver selector
- `/reallocations` — Reallocation list
- `/reallocations/new` — New reallocation form
- `/reallocations/:id` — Detail + approve/reject
- `/purchase-orders` — PO list + search/filter by status
- `/purchase-orders/new` — New PO form
- `/purchase-orders/:id` — PO detail + payment request creation
- `/payment-requests` — Payment list
- `/payment-requests/:id` — Payment detail + SWIFT reference update
- `/forecasts` — Quarterly forecast list
- `/forecasts/new` — Submit forecast (month1/month2/month3 breakdown)
- `/forecasts/report` — Quarterly report table
- `/approvals` — Unified approval queue (BRs + reallocations + payments)
- `/users` — User management (CRUD)

## Seed Data

Database seeded with realistic FY2026 data:
- 5 users (2 budget controllers, 2 owners, 1 view_only)
- 3 projects (IT Infrastructure, Office Renovation, ERP Migration)
- 8 CAPEX lines (including parent/child hierarchy)
- 5 purchase orders (Dell, Cisco, Microsoft, BuildRight, Herman Miller)
- 3 payment requests (1 pending)
- 3 budget requests (1 approved, 2 pending)
- 2 reallocations (1 approved, 1 pending)
- 5 quarterly forecasts
- 12 activity log entries

## Important Notes

- Monetary fields stored as PostgreSQL `numeric` strings; routes convert with `Number()` in responses
- `forecasts` router defines `/forecasts/quarterly-report` BEFORE `/forecasts/:id` to avoid route collision
- Frontend uses `wouter` for routing; `<Link>` renders `<a>` directly — never wrap in another `<a>`
- All API hooks from `@workspace/api-client-react` are generated via Orval codegen
- `api-zod` index.ts exports only `export * from "./generated/api"` — NOT `./generated/types`
