# Infrastructure

## Local development

`docker-compose.yml` runs PostgreSQL 17, Redis 7 and Mailpit (a fake inbox at http://localhost:8025).

```powershell
pnpm infra:up
pnpm infra:down
```

## Target cloud layout (AWS, for staging and production)

This is the plan, not yet provisioned. Nothing is deployed in Phase 0 by decision.

```
Route 53 -> CloudFront (CDN, TLS)
                |-> S3 (photos, voice notes; private, signed URLs)
Route 53 -> Application Load Balancer (TLS, health checks on /health/ready)
                |-> ECS Fargate service "api"      (2+ tasks, autoscaling on CPU and latency)
                |-> ECS Fargate service "worker"   (queues, push, payouts; same image)
                |-> ECS Fargate service "admin"    (Next.js standalone image)
Private subnets: RDS PostgreSQL (Multi-AZ, automated backups + PITR), ElastiCache Redis
Secrets Manager (database URL, payout encryption key, provider keys)
CloudWatch (logs, metrics, alarms) + Sentry (errors)
```

| Environment | Purpose                            | Notes                                           |
| ----------- | ---------------------------------- | ----------------------------------------------- |
| local       | Day-to-day development             | Docker Compose                                  |
| staging     | Feature review, mobile test builds | Smaller instances, same topology, seeded cities |
| production  | Real users                         | Multi-AZ, backups, alarms, deletion protection  |

Infrastructure will be written as Terraform in `infra/terraform` when staging is created (Phase 1), so
environments are reproducible and reviewed like code. Terraform is not installed or validated in this repository yet.

## Images

`apps/api/Dockerfile` and `apps/admin/Dockerfile` build from the repository root. CI builds both on every
pull request. They have not been built locally because Docker is not installed on the author's machine;
the first CI run is their first real build.
