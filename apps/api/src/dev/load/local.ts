/**
 * A load test on one computer with nothing to install: database, API and crowd each in their own
 * process. It finds broken promises (an oversold event, a lost message, a leak) and slow code. The
 * numbers are this computer's: its database runs in WebAssembly and answers one question at a time.
 * What production holds is measured on staging with `run.js`.
 *
 *   pnpm load:local [--visitors 100] [--rush 300] [--sockets 200] [--seconds 60]
 *                  [--people 20000] [--keep a-folder] [--cpu a-folder]
 *
 * `--cpu` leaves a .cpuprofile of the API there: open it in Chrome's DevTools to see where its time goes.
 */
import '../dev-env.js';
import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../../generated/prisma/client.js';
import { seedReferenceData } from '../../seed/seed.js';
import { startInProcessDatabase } from '../in-process-database.js';
import { crowdOf } from './crowd.js';
import { prepare } from './prepare.js';

const { values } = parseArgs({
  options: {
    visitors: { type: 'string', default: '100' },
    rush: { type: 'string', default: '300' },
    sockets: { type: 'string', default: '200' },
    seconds: { type: 'string', default: '60' },
    think: { type: 'string', default: '10' },
    /** Members in the database, which is not how many of them come. */
    people: { type: 'string', default: '20000' },
    keep: { type: 'string' },
    cpu: { type: 'string' },
  },
});
const { keep, people, cpu, ...plan } = values;
const PORT = 3901;
const METRICS_TOKEN = 'metrics-token-for-a-local-load-test';
const children: ChildProcess[] = [];
const work = mkdtempSync(join(tmpdir(), 'gatherly-load-'));

const database = await startInProcessDatabase(keep);
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: database.url, max: 1 }),
});
await seedReferenceData(prisma);
await prisma.$disconnect();
const db = new pg.Client({ connectionString: database.url });
await db.connect();
const cast = await prepare(db, {
  people: Math.max(Number(plan.visitors), Number(plan.rush), Number(plan.sockets)),
  jwtSecret: process.env.JWT_ACCESS_SECRET!,
  size: crowdOf(Number(people)),
});
await db.query('SET random_page_cost = 1.1');
await db.end();
const castFile = join(work, 'cast.json');
writeFileSync(castFile, JSON.stringify(cast));

/** Numbers from the API itself, to compare before and after. */
async function numbers() {
  const text = await (
    await fetch(`http://127.0.0.1:${PORT}/metrics`, {
      headers: { authorization: `Bearer ${METRICS_TOKEN}` },
    })
  ).text();
  const read = (name: string) => Number(new RegExp(`^${name} (.*)$`, 'm').exec(text)?.[1]);
  const requests = [...text.matchAll(/^http_request_duration_seconds_count.* (\d+)$/gm)];
  const line = [
    `memory ${Math.round(read('process_resident_memory_bytes') / 1048576)} MB`,
    `event loop p99 ${Math.round(read('process_event_loop_delay_p99_seconds') * 1000)} ms`,
    `live connections ${read('live_connections')}`,
    `requests open ${read('http_requests_in_flight')}`,
  ].join(', ');
  return {
    line,
    cpuSeconds: read('process_cpu_seconds'),
    requests: requests.reduce((sum, match) => sum + Number(match[1]), 0),
  };
}

let code = 1;
try {
  const api = fork(join(import.meta.dirname, 'api.js'), {
    execArgv: cpu ? ['--cpu-prof', `--cpu-prof-dir=${cpu}`] : [],
    env: {
      ...process.env,
      PORT: String(PORT),
      DATABASE_URL: database.url,
      // See test/support/test-app.ts: this database mixes up several connections.
      DATABASE_POOL_MAX: '1',
      METRICS_TOKEN,
    },
  });
  children.push(api);
  await once(api, 'message');
  const before = await numbers();
  // The database lives in this process, and next to nothing else does.
  const database0 = process.cpuUsage();
  console.log(`Before: ${before.line}`);

  const crowd = fork(join(import.meta.dirname, 'run.js'), [
    `--url=http://127.0.0.1:${PORT}`,
    `--cast=${castFile}`,
    '--any-speed',
    ...Object.entries(plan).map(([name, value]) => `--${name}=${value}`),
  ]);
  children.push(crowd);
  [code] = (await once(crowd, 'exit')) as [number];
  const after = await numbers();
  console.log(`After: ${after.line}`);
  const each = (after.cpuSeconds - before.cpuSeconds) / (after.requests - before.requests);
  // Without the database, so this carries over to other machines: it says what one core can serve.
  console.log(`The API itself used ${(each * 1000).toFixed(1)} ms of processor time per request.`);
  const spent = process.cpuUsage(database0);
  const ofDatabase = (spent.user + spent.system) / 1000 / (after.requests - before.requests);
  console.log(
    `The database used ${ofDatabase.toFixed(1)} ms (several times less outside WebAssembly).`,
  );
} finally {
  for (const child of children) if (child.connected) child.disconnect();
  // Its profile is written on the way out.
  if (cpu) await sleep(5000);
  await database.stop();
  // Holds sign-in tokens.
  rmSync(work, { recursive: true, force: true });
}
process.exit(code);
