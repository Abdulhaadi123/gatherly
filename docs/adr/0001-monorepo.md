# ADR 0001: One monorepo (pnpm + Turborepo)

Status: accepted

## Context

Backend, mobile app and admin panel change together (a new ticket field touches all three). The team
is 4 to 5 people and all three apps are TypeScript.

## Decision

One repository: `apps/api`, `apps/mobile`, `apps/admin`, `packages/api-client`, with pnpm workspaces
and Turborepo for cached, dependency-ordered tasks.

## Consequences

- A change to an endpoint and its callers is one pull request and one review.
- The backend exports an OpenAPI contract; `packages/api-client` turns it into types that mobile and
  admin compile against, so drift fails the build.
- Each app still builds, tests and deploys on its own (separate Dockerfiles, separate CI paths).
- If a part must be shared with an outside party, CODEOWNERS and a split are still possible later.
