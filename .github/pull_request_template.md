## What and why

<!-- One or two sentences. Link the phase / feature from docs/ROADMAP.md. -->

## Checklist

- [ ] `pnpm verify` passes locally
- [ ] Backend change? `pnpm gen:api` was run and the contract files are committed
- [ ] Database change? New migration added (never edit an applied one) and covered in `apps/api/test/migrations.e2e-spec.ts` when it adds a rule
- [ ] New screen? Works in English and Arabic (RTL) and in dark mode
- [ ] New endpoint? Pagination, rate limit and permission check considered (docs/SCALABILITY.md, docs/SECURITY.md)
- [ ] No secrets, personal data or real photos committed
