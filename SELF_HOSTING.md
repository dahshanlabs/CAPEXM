# Self-Hosting Guide — CAPEX & OPEX Management Platform

This guide explains how to run the platform locally or on your own server without Replit.

## Prerequisites

- **Node.js 22+** — https://nodejs.org
- **pnpm 10+** — `npm install -g pnpm`
- **PostgreSQL 16+** — https://www.postgresql.org (or use Docker)
- **Git**

---

## Option A — Docker Compose (Recommended)

The easiest way to run everything locally.

### 1. Clone the repository

```bash
git clone https://github.com/dahshanlabs/CAPEXM.git
cd CAPEXM
```

### 2. Copy env file

```bash
cp .env.example .env
# Edit .env if needed (the defaults work with docker-compose)
```

### 3. Start all services

```bash
docker compose up --build
```

This starts:
- **PostgreSQL** on port 5432
- **API Server** on port 8080 (`http://localhost:8080/api`)
- **Frontend** on port 3000 (`http://localhost:3000`)

### 4. Seed the database (first run only)

```bash
docker compose exec api node -e "require('./dist/index.mjs')"
# Or run the seed script locally:
pnpm install
pnpm --filter @workspace/scripts run seed
```

### 5. Access the app

Open `http://localhost:3000` in your browser.

---

## Option B — Manual Setup (without Docker)

### 1. Clone and install

```bash
git clone https://github.com/dahshanlabs/CAPEXM.git
cd CAPEXM
pnpm install
```

### 2. Create a PostgreSQL database

```sql
CREATE USER capex WITH PASSWORD 'capex_secret';
CREATE DATABASE capexdb OWNER capex;
```

### 3. Configure environment variables

```bash
cp .env.example .env
# Edit .env with your actual DB credentials
```

### 4. Push the database schema

```bash
source .env  # or set env vars manually
pnpm --filter @workspace/db run push
```

### 5. Seed demo data (optional)

```bash
pnpm --filter @workspace/scripts run seed
```

### 6. Start the API server

```bash
# Terminal 1
pnpm --filter @workspace/api-server run dev
```

### 7. Start the frontend

```bash
# Terminal 2
pnpm --filter @workspace/capex-app run dev
```

### 8. Access the app

Open `http://localhost:5173` (Vite default) or the port shown in your terminal.

---

## Environment Variables Reference

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `SESSION_SECRET` | Yes | Random string ≥ 32 chars for session signing |
| `NODE_ENV` | No | `development` or `production` (default: development) |
| `PORT` | No | API server port (default: 8080) |
| `BASE_PATH` | No | API base path (default: /api) |

---

## GitHub Push Setup

To push code changes back to GitHub:

1. Add a GitHub Personal Access Token as a secret named `GITHUB_TOKEN`
2. Run:

```bash
git remote add origin https://$GITHUB_TOKEN@github.com/dahshanlabs/CAPEXM.git
git push -u origin main
```

---

## Production Deployment

For production, set these additional environment variables:

```bash
NODE_ENV=production
SESSION_SECRET=<strong random value>
DATABASE_URL=<your production DB URL>
```

Build the frontend for production:

```bash
pnpm --filter @workspace/capex-app run build
# Serve the dist/ folder with any static file server (nginx, serve, etc.)
```

Build the API for production:

```bash
pnpm --filter @workspace/api-server run build
node artifacts/api-server/dist/index.mjs
```
