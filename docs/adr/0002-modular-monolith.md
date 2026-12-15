# ADR 0002: Modular monolith, not microservices

Status: accepted

## Context

The target load (10,000 users, headroom to 100,000) is small for a single well-built service. A small team
pays heavily for microservices: more deployments, network failures between services, harder debugging
and distributed transactions around tickets and money.

## Decision

One NestJS application organised in modules (auth, users, circles, plans, events, tickets, payments,
feed, chat, notifications, meet, admin). A module may only use another module through its exported
service, never its tables. Background workers and the WebSocket gateway run from the same codebase as
separate process types so they scale independently.

## Consequences

- Transactions across tickets, payments and the ledger stay simple and correct.
- Boundaries are real, so a module (chat first, if it ever needs to) can be extracted without a rewrite.
- We do not run a service mesh, per-service databases or message brokers before they are needed.
