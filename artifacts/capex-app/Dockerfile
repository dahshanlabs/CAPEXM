FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY lib/ ./lib/
COPY artifacts/capex-app/ ./artifacts/capex-app/

RUN pnpm install --frozen-lockfile

WORKDIR /app/artifacts/capex-app
RUN pnpm run build

FROM node:22-alpine
WORKDIR /app

RUN npm install -g serve

COPY --from=builder /app/artifacts/capex-app/dist ./dist

ENV PORT=3000
EXPOSE 3000

CMD ["serve", "-s", "dist", "-l", "3000"]
