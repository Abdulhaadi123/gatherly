import { defineConfig } from 'prisma/config';

// `prisma generate` and `prisma validate` do not need a database, so the URL
// falls back to a placeholder. `migrate` always runs against the real DATABASE_URL.
export default defineConfig({
  // A folder: every *.prisma file inside is one part of the schema.
  schema: 'prisma/schema',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url:
      process.env.DATABASE_URL ?? 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
  },
});
