# syntax=docker/dockerfile:1.7
# Build from the REPOSITORY ROOT:  docker build -f apps/admin/Dockerfile -t gatherly-admin .

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/admin/package.json apps/admin/
COPY packages/api-client/package.json packages/api-client/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @gatherly/admin...

FROM deps AS build
COPY packages/api-client packages/api-client
COPY apps/admin apps/admin
RUN pnpm --filter @gatherly/api-client build && pnpm --filter @gatherly/admin build

# `output: "standalone"` (next.config.ts) copies only the files the server needs.
FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=3001 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/admin/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/admin/.next/static ./apps/admin/.next/static
USER app
EXPOSE 3001
CMD ["node", "apps/admin/server.js"]
