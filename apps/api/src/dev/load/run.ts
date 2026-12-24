/**
 * Plays a crowd against a running API and says whether it held.
 *
 *   node dist/dev/load/run.js --url https://staging.example.com --cast cast.json \
 *        --visitors 10000 --rush 500 --sockets 2000 --seconds 300
 *
 * Exit code 1 when a promise from docs/SCALABILITY.md is broken. A soak test is the same with
 * `--seconds 14400`. One computer opens about 10,000 connections; for more, run it on several.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { WebSocket } from 'ws';
import type { Cast } from './prepare.js';

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    cast: { type: 'string' },
    visitors: { type: 'string', default: '1000' },
    rush: { type: 'string', default: '500' },
    sockets: { type: 'string', default: '500' },
    seconds: { type: 'string', default: '60' },
    /** Seconds a visitor looks at a screen before the next tap, on average. */
    think: { type: 'string', default: '10' },
    /** Only what must be right at any speed: for a computer that is not the one members will use. */
    'any-speed': { type: 'boolean', default: false },
  },
});
if (!values.url || !values.cast) throw new Error('Give --url and --cast.');
if (/prod/i.test(values.url)) throw new Error('Never against production.');

const anySpeed = values['any-speed'];
const base = new URL(values.url);
const cast = JSON.parse(readFileSync(values.cast, 'utf8')) as Cast;
const [visitors, rush, sockets, seconds, think] = (
  ['visitors', 'rush', 'sockets', 'seconds', 'think'] as const
).map((name) => Number(values[name])) as [number, number, number, number, number];
type Person = Cast['people'][number];

const web = base.protocol === 'https:' ? https : http;
const agent = new web.Agent({ keepAlive: true, maxSockets: Infinity });
/**
 * Milliseconds per step. `failed`: the server broke, gave up or slowed people down. `refused`: it said
 * no, as it should to somebody who was blocked or came too late; many of them mean a broken test.
 * `again`: it was too busy and said when to come back, which the phone then does by itself.
 */
const steps = new Map<
  string,
  { times: number[]; failed: number; refused: number; again: number }
>();
/** As the app does (`shouldRetry` in apps/mobile/src/lib/query-client.ts). */
const TRIES = 5;

interface Answer {
  status: number;
  body: any;
  /** Seconds, when the server is too busy to begin with this. */
  comeBack?: number;
}
function call(person: Person, method: string, path: string, body?: unknown): Promise<Answer> {
  return new Promise((resolve) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const request = web.request(
      new URL(path, base),
      {
        agent,
        method,
        timeout: 30_000,
        headers: {
          authorization: `Bearer ${person.token}`,
          'accept-encoding': 'identity',
          ...(payload && {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(payload),
          }),
        },
      },
      (response) => {
        const parts: Buffer[] = [];
        response.on('data', (part: Buffer) => parts.push(part));
        response.on('error', () => resolve({ status: 0, body: null }));
        response.on('end', () => {
          const text = Buffer.concat(parts).toString('utf8');
          let parsed: unknown = null;
          try {
            parsed = JSON.parse(text);
          } catch {
            // An empty answer.
          }
          const status = response.statusCode ?? 0;
          const comeBack =
            status === 503 ? Number(response.headers['retry-after']) || undefined : undefined;
          resolve({ status, body: parsed, comeBack });
        });
      },
    );
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve({ status: 0, body: null }));
    request.end(payload);
  });
}

const RUSH = 'rush for seats';

/** One tap, timed under `name`. */
async function step(person: Person, name: string, path: string, method = 'GET', body?: unknown) {
  const started = performance.now();
  const row = steps.get(name) ?? { times: [], failed: 0, refused: 0, again: 0 };
  steps.set(name, row);
  let answer = await call(person, method, path, body);
  for (let tried = 1; answer.comeBack && tried < TRIES; tried += 1) {
    row.again += 1;
    await sleep(answer.comeBack * 1000 * (1 + Math.random() / 2));
    answer = await call(person, method, path, body);
  }
  row.times.push(performance.now() - started);
  if (answer.status === 0 || answer.status >= 500 || answer.status === 429) row.failed += 1;
  else if (answer.status >= 400) row.refused += 1;
  return answer;
}
const oneOf = <T>(list: T[] | undefined): T | undefined =>
  list?.[Math.floor(Math.random() * list.length)];

/** What somebody does with the app open, screen by screen. Ids come from the lists, as on a phone. */
async function visit(person: Person, look: () => Promise<boolean>): Promise<void> {
  const get = (name: string, path: string) => step(person, name, path);
  const [, , posts] = await Promise.all([
    get('me', '/v1/me'),
    get('unread', '/v1/notifications/unread-count'),
    // As the app opens it.
    get('home posts', '/v1/posts?sort=recommended'),
    get('home friends', '/v1/friends/activity'),
  ]);
  if (!(await look())) return;
  const post = oneOf<{ id: string }>(posts.body?.items);
  if (post) {
    await get('comments', `/v1/posts/${post.id}/comments`);
    if (Math.random() < 0.3) await step(person, 'like', `/v1/posts/${post.id}/like`, 'PUT');
  }
  if (posts.body?.nextCursor)
    await get(
      'home posts, next page',
      `/v1/posts?sort=recommended&cursor=${encodeURIComponent(posts.body.nextCursor)}`,
    );
  if (!(await look())) return;

  const events = await get('events', '/v1/events');
  if (!(await look())) return;
  const event = oneOf<{ id: string }>(events.body?.items);
  if (event) await get('event', `/v1/events/${event.id}`);
  if (!(await look())) return;

  const circles = await get('circles', '/v1/circles');
  const circle = oneOf<{ id: string }>(circles.body?.items);
  if (circle) {
    await Promise.all([
      get('circle', `/v1/circles/${circle.id}`),
      get('circle posts', `/v1/posts?circleId=${circle.id}`),
    ]);
  }
  if (!(await look())) return;

  await Promise.all([get('plans', '/v1/plans'), get('meet deck', '/v1/meet/deck')]);
  if (!(await look())) return;

  const chats = await get('chats', '/v1/chats');
  // Friends I have not written to yet are listed too, without a chat.
  const chat = oneOf<{ conversationId: string | null }>(chats.body?.items);
  if (chat?.conversationId) await get('messages', `/v1/chats/${chat.conversationId}/messages`);
  await get('notifications', '/v1/notifications');
}

async function browse(until: number): Promise<void> {
  await Promise.all(
    Array.from({ length: visitors }, async (_, i) => {
      const person = cast.people[i % cast.people.length]!;
      const look = async () => {
        await sleep(think * 1000 * (0.5 + Math.random()));
        return Date.now() < until;
      };
      // They arrive over the first sixth of the test, not in the same millisecond.
      await sleep((Math.random() * seconds * 1000) / 6);
      while (Date.now() < until) {
        await visit(person, look);
        if (!(await look())) return;
      }
    }),
  );
}

/** Everybody asks for a seat at one event within two seconds. */
async function seatRush(): Promise<string[]> {
  const { eventId, seats } = cast.rush;
  const people = cast.people.slice(0, rush);
  const answers = await Promise.all(
    people.map(async (person) => {
      await sleep(Math.random() * 2000);
      return step(person, RUSH, `/v1/events/${eventId}/registration`, 'POST', {});
    }),
  );
  const got = answers.filter((a) => a.status < 300).length;
  const full = answers.filter((a) => a.body?.error?.code === 'event_full').length;
  console.log(`\nRush: ${people.length} asked, ${got} got a seat, ${full} were told it is full.`);
  const expected = Math.min(seats, people.length);
  return got === expected && got + full === people.length
    ? []
    : [`rush: expected exactly ${expected} seats and "full" for the rest`];
}

/** Pairs of phones with the same chat open: one writes, the other must hear it. */
async function chatting(until: number): Promise<string[]> {
  const pairs = cast.chats.slice(0, Math.floor(sockets / 2));
  const heard: number[] = [];
  const waiting = new Map<string, number>();
  let dropped = 0;

  const open = (person: Person, chatId: string, listens: boolean) =>
    new Promise<WebSocket | null>((resolve) => {
      const socket = new WebSocket(new URL('/ws', base.href.replace(/^http/, 'ws')));
      const giveUp = setTimeout(() => {
        socket.terminate();
        resolve(null);
      }, 30_000);
      socket.on('open', () => socket.send(JSON.stringify({ type: 'auth', token: person.token })));
      socket.on('error', () => undefined);
      socket.on('message', (data) => {
        const event = JSON.parse((data as Buffer).toString('utf8'));
        if (event.type === 'ready')
          socket.send(JSON.stringify({ type: 'subscribe', conversationId: chatId }));
        if (event.type === 'subscribed') {
          clearTimeout(giveUp);
          resolve(socket);
        }
        if (listens && event.type === 'message') {
          const sent = waiting.get(chatId);
          if (sent !== undefined) heard.push(performance.now() - sent);
          waiting.delete(chatId);
        }
      });
    });

  const talks: Promise<void>[] = [];
  let connected = 0;
  let sent = 0;
  for (const chat of pairs) {
    talks.push(
      (async () => {
        await sleep((Math.random() * seconds * 1000) / 6);
        const phones = [
          await open(cast.people[chat.a]!, chat.id, false),
          await open(cast.people[chat.b]!, chat.id, true),
        ].filter((socket) => socket !== null);
        connected += phones.length;
        for (const socket of phones) socket.on('close', () => Date.now() < until && (dropped += 1));
        while (phones.length === 2 && Date.now() < until - 5000) {
          await sleep(think * 1000 * (0.5 + Math.random()));
          waiting.set(chat.id, performance.now());
          const answer = await step(
            cast.people[chat.a]!,
            'send message',
            `/v1/chats/${chat.id}/messages`,
            'POST',
            { kind: 'TEXT', body: 'Hello from the load test', clientId: randomUUID() },
          );
          if (answer.status < 300) sent += 1;
          else waiting.delete(chat.id);
        }
        await sleep(Math.max(0, until - Date.now()));
        for (const socket of phones) socket.terminate();
      })(),
    );
  }
  await Promise.all(talks);
  const p95 = percentile(heard, 0.95);
  console.log(
    `\nChat: ${connected} connections, ${sent} messages sent, ${heard.length} heard, delivery p95 ${p95} ms, ${dropped} dropped.`,
  );
  return [
    ...(connected < pairs.length * 2
      ? [`chat: only ${connected} of ${pairs.length * 2} connected`]
      : []),
    ...(p95 >= 1000 && !anySpeed ? [`chat: delivery p95 ${p95} ms, promised under 1000`] : []),
    ...(waiting.size > 0 ? [`chat: ${waiting.size} messages never arrived`] : []),
    ...(dropped > 0 ? [`chat: ${dropped} connections dropped`] : []),
  ];
}

function percentile(times: number[], part: number): number {
  const sorted = times.toSorted((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] ?? 0);
}

const started = Date.now();
const until = started + seconds * 1000;
const rushing = sleep((seconds * 1000) / 2).then(seatRush);
const broken = (await Promise.all([rushing, chatting(until), browse(until)])).flatMap(
  (r) => r ?? [],
);

const all = [...steps.values()].flatMap((row) => row.times);
const failed = [...steps.values()].reduce((sum, row) => sum + row.failed, 0);
const took = (Date.now() - started) / 1000;
console.log(
  `\n${visitors} visitors, ${all.length} requests, ${(all.length / took).toFixed(0)} a second\n`,
);
console.table(
  Object.fromEntries(
    [...steps].map(([name, { times, failed: bad, refused, again }]) => [
      name,
      {
        requests: times.length,
        p50: percentile(times, 0.5),
        p95: percentile(times, 0.95),
        p99: percentile(times, 0.99),
        failed: bad,
        refused,
        again,
      },
    ]),
  ),
);
const p95 = percentile(all, 0.95);
const errors = (100 * failed) / Math.max(1, all.length);
if (p95 >= 500 && !anySpeed) broken.push(`p95 ${p95} ms, promised under 500`);
if (errors >= 0.5) broken.push(`${errors.toFixed(2)}% failed, promised under 0.5%`);
// Only a full event says no. Anything else means that this test, or a rule of the API, is wrong.
for (const [name, { times, refused }] of steps)
  if (name !== RUSH && refused / times.length >= 0.05)
    broken.push(`${name}: ${refused} of ${times.length} refused`);
console.log(
  broken.length === 0 ? `Held. p95 ${p95} ms.` : `Did not hold:\n- ${broken.join('\n- ')}`,
);
agent.destroy();
process.exit(broken.length === 0 ? 0 : 1);
