import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

// src/dev -> apps/api/prisma (the same distance from dist/dev after the build).
const MIGRATIONS = join(import.meta.dirname, '../../prisma/migrations');

export interface InProcessDatabase {
  /** Postgres wire-protocol URL: the real Prisma client connects exactly as it would in production. */
  url: string;
  db: PGlite;
  stop(): Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Development and test tooling only (never imported by the real server).
 * A complete, empty Postgres (in-process, no Docker) with every migration applied,
 * reachable over a TCP socket so the real Prisma client and its pg adapter are exercised.
 */
export async function startInProcessDatabase(): Promise<InProcessDatabase> {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  const folders = readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const folder of folders) {
    await db.exec(readFileSync(join(MIGRATIONS, folder, 'migration.sql'), 'utf8'));
  }

  const port = await freePort();
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port, maxConnections: 8 });
  await server.start();

  return {
    url: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`,
    db,
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}
