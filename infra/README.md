# Infrastructure

## Local development

`docker-compose.yml` runs PostgreSQL 17, Redis 7 and Mailpit (a fake inbox at http://localhost:8025).

```powershell
pnpm infra:up
pnpm infra:down
```

## Target cloud layout (AWS, for staging and production)

This is the plan, not yet provisioned: it needs the AWS account and a domain.

```
Route 53 -> CloudFront (CDN, TLS)
                |-> S3 (photos, voice notes; private, signed URLs)
                |-> S3 (the public pages of `site/`: terms, privacy, support, status)
Route 53 -> Application Load Balancer (TLS, health checks on /health/ready)
                |-> ECS Fargate service "api"      (2+ tasks, autoscaling on CPU and latency)
                |-> ECS Fargate service "admin"    (Next.js standalone image)
Private subnets: RDS PostgreSQL (Multi-AZ, automated backups + PITR), ElastiCache Redis
Secrets Manager (database URL, payout encryption key, provider keys)
CloudWatch (logs), Prometheus + Grafana or a hosted one (reads /metrics, `monitoring/alerts.yml`)
A second region: the daily dump of `backup/backup.sh`, kept 35 days
```

| Environment | Purpose                            | Notes                                           |
| ----------- | ---------------------------------- | ----------------------------------------------- |
| local       | Day-to-day development             | Docker Compose                                  |
| staging     | Feature review, mobile test builds | Smaller instances, same topology, seeded cities |
| production  | Real users                         | Multi-AZ, backups, alarms, deletion protection  |

Infrastructure will be written as Terraform in `infra/terraform` when staging is created (Phase 1), so
environments are reproducible and reviewed like code. Terraform is not installed or validated in this repository yet.

## What to set on the first day

| Where         | What                                                                                                                                                                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database      | PostgreSQL 17 with `pg_trgm`, copies for at least 7 days, deletion protection. `random_page_cost = 1.1`: the disks are SSDs. The migration tries to set it and carries on where it may not; then set it in the parameter group.                 |
| Connections   | `DATABASE_POOL_MAX` × most instances < `max_connections`. A pooler (RDS Proxy, PgBouncer) refuses the timeouts the API sends when it connects: set them on the role instead, and see `docs/SCALABILITY.md`, section 3, for prepared statements. |
| Load balancer | `/health/ready` as the check, WebSockets on `/ws`, idle timeout under 65 seconds, `/metrics` closed to the outside.                                                                                                                             |
| API           | 2 or more tasks, `REALTIME_BUS=redis`, `TRUST_PROXY` set to the number of proxies, 30 seconds to shut down.                                                                                                                                     |
| Backup job    | `backup/backup.sh` once a day from a task of its own, with a role that may only read.                                                                                                                                                           |
| Alarms        | `monitoring/alerts.yml`. Each points to its part of `docs/RUNBOOK.md`.                                                                                                                                                                          |

## Images

`apps/api/Dockerfile` and `apps/admin/Dockerfile` build from the repository root. CI builds both on every
pull request. They have not been built locally because Docker is not installed on the author's machine;
the first CI run is their first real build.
