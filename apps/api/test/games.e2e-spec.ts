import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { GameType } from '../src/generated/prisma/client.js';
import { GamesService } from '../src/modules/games/games.service.js';
import { LogPushSender } from '../src/modules/push/push.sender.js';
import { PushService } from '../src/modules/push/push.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { activeUser, type TestUser } from './support/helpers.js';
import { createTestContext, type TestContext } from './support/test-app.js';

let ctx: TestContext;
let cityId: string;
let abroadId: string;
let socketUrl: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.prisma.city.findFirstOrThrow({ where: { name: 'Multan' } })).id;
  abroadId = (await ctx.prisma.city.create({ data: { name: 'Elsewhere', country: 'ZZ' } })).id; // prettier-ignore
  await ctx.app.listen(0);
  socketUrl = `ws://127.0.0.1:${(ctx.app.getHttpServer().address() as AddressInfo).port}/ws`;
});
afterAll(() => ctx.close());

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});
async function person(name: string, city = cityId): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: city } });
  return user;
}
const befriend = (a: TestUser, b: TestUser) =>
  ctx.prisma.connection.create({
    data: { requesterId: a.id, addresseeId: b.id, status: 'ACCEPTED' },
  });
async function pair(): Promise<[TestUser, TestUser, string]> {
  const [a, b] = await Promise.all([person('Ali'), person('Bea')]);
  await befriend(a, b);
  const { body } = await api(a).post('/chats/open', { kind: 'direct', refId: b.id }).expect(200);
  return [a, b, body.conversationId];
}
async function group(size: number): Promise<[TestUser[], string]> {
  const people = await Promise.all(Array.from({ length: size }, (_, i) => person(`P${i}`)));
  for (const p of people.slice(1)) await befriend(people[0]!, p);
  const { body } = await api(people[0]!)
    .post('/chats/groups', { title: 'Players', memberIds: people.slice(1).map((p) => p.id) })
    .expect(201);
  return [people, body.conversationId];
}
const challenge = async (who: TestUser, chat: string, type: GameType, extra: object = {}) =>
  (
    await api(who)
      .post(`/chats/${chat}/games`, { type, ...extra })
      .expect(201)
  ).body.game;
const move = (who: TestUser, id: string, body: object) =>
  api(who).post(`/games/${id}/moves`, { move: body });
const view = async (who: TestUser, id: string) =>
  (await api(who).get(`/games/${id}`).expect(200)).body;

/** An accepted game, with the players in the order they move. */
async function started(type: GameType, extra: object = {}) {
  const [a, b, chat] = await pair();
  const { id } = await challenge(a, chat, type, extra);
  const game = (await api(b).post(`/games/${id}/join`).expect(200)).body;
  const order = game.active[0] === 0 ? [a, b] : [b, a];
  return { a, b, chat, id: id as string, first: order[0]!, second: order[1]!, game };
}
/** Four in a column for whoever moves first. */
async function winFour(id: string, first: TestUser, second: TestUser) {
  for (let i = 0; i < 3; i += 1) {
    await move(first, id, { game: 'CONNECT_FOUR', column: 0 }).expect(200);
    await move(second, id, { game: 'CONNECT_FOUR', column: 1 }).expect(200);
  }
  return (await move(first, id, { game: 'CONNECT_FOUR', column: 0 }).expect(200)).body;
}

describe('a challenge', () => {
  it('stands in the chat as a card, and can be accepted once', async () => {
    const [[a, b, c], chat] = (await group(3)) as [[TestUser, TestUser, TestUser], string];
    const card = await challenge(a, chat, 'CONNECT_FOUR');
    expect(card).toMatchObject({ status: 'CHALLENGE_OPEN', playerCount: 1, joined: true });
    const seen = (await api(b).get(`/chats/${chat}/messages`).expect(200)).body.items[0];
    expect(seen).toMatchObject({ kind: 'GAME', game: { id: card.id, joined: false } });
    // Two people tap "Play" at the same moment.
    const results = await Promise.all(
      [b, c].map((p) =>
        api(p)
          .post(`/games/${card.id}/join`)
          .then((r) => r.status),
      ),
    );
    expect(results.sort()).toEqual([200, 409]);
    const after = (await api(a).get(`/chats/${chat}/messages`).expect(200)).body.items[0];
    expect(after.game).toMatchObject({ status: 'ACTIVE', playerCount: 2 });
    expect(after.game.turnUserId).toBeTruthy();
  });

  it('is not repeated while it waits, and cannot be deleted like a message', async () => {
    const [a, b, chat] = await pair();
    const card = await challenge(a, chat, 'LUDO');
    const again = await api(a).post(`/chats/${chat}/games`, { type: 'LUDO' }).expect(409);
    expect(again.body.error.code).toBe('game_already_open');
    const message = (await api(a).get(`/chats/${chat}/messages`)).body.items[0];
    await api(a).del(`/chats/${chat}/messages/${message.id}`).expect(404);
    await api(b).del(`/games/${card.id}`).expect(204);
    expect(await view(a, card.id)).toMatchObject({ status: 'CANCELLED', view: null });
    await api(b).post(`/games/${card.id}/join`).expect(409);
  });

  it('is found from the chat list until it is over', async () => {
    const [a, b, chat] = await pair();
    const current = async (who: TestUser) =>
      (await api(who).get(`/chats/${chat}/games/current`).expect(200)).body.gameId;
    expect(await current(a)).toBeNull();
    const card = await challenge(a, chat, 'CONNECT_FOUR');
    expect(await current(b)).toBe(card.id);
    await api(b).post(`/games/${card.id}/join`).expect(200);
    expect(await current(a)).toBe(card.id);
    await api(a).post(`/games/${card.id}/resign`).expect(200);
    expect(await current(b)).toBeNull();
  });

  it('has a daily limit in group chats, which Premium lifts', async () => {
    const [[me], chat] = (await group(2)) as [[TestUser], string];
    await ctx.prisma.gameSession.createMany({
      data: Array.from({ length: 9 }, () => ({
        conversationId: chat,
        type: 'LUDO' as const,
        status: 'CANCELLED' as const,
        createdById: me.id,
      })),
    });
    const { id } = await challenge(me, chat, 'LUDO');
    await api(me).del(`/games/${id}`).expect(204);
    const refused = await api(me).post(`/chats/${chat}/games`, { type: 'LUDO' }).expect(403);
    expect(refused.body.error.code).toBe('challenges_used_up');
    // Among friends nothing is counted.
    const friend = await person('Friend');
    await befriend(me, friend);
    const direct = await api(me).post('/chats/open', { kind: 'direct', refId: friend.id });
    await challenge(me, direct.body.conversationId, 'LUDO');

    await ctx.prisma.subscription.create({
      data: {
        userId: me.id,
        plan: 'PREMIUM',
        status: 'ACTIVE',
        store: 'GOOGLE_PLAY',
        storeTransactionId: 'test-premium-games',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    await challenge(me, chat, 'LUDO');
  });

  it('is nothing for strangers, and ends where a block begins', async () => {
    const { a, b, chat, id, first } = await started('CONNECT_FOUR');
    const stranger = await person('Stranger');
    await api(stranger).get(`/games/${id}`).expect(404);
    await api(stranger).post(`/chats/${chat}/games`, { type: 'CHESS' }).expect(404);
    await move(stranger, id, { game: 'CONNECT_FOUR', column: 0 }).expect(404);
    await api(a).post(`/blocks`, { userId: b.id });
    await ctx.prisma.block.createMany({
      data: [{ blockerId: a.id, blockedId: b.id }],
      skipDuplicates: true,
    });
    await move(first, id, { game: 'CONNECT_FOUR', column: 0 }).expect(404);
    await api(b).post(`/chats/${chat}/games`, { type: 'CHESS' }).expect(403);
  });

  it('needs a group for the games a whole chat plays', async () => {
    const [a, , chat] = await pair();
    const { body } = await api(a)
      .post(`/chats/${chat}/games`, { type: 'TRIVIA_NIGHT' })
      .expect(400);
    expect(body.error.code).toBe('game_needs_group');
  });

  it('sends a notification in the language of the phone, unless games are switched off', async () => {
    const sender = ctx.app.get(LogPushSender);
    const push = ctx.app.get(PushService);
    const [a, b, chat] = await pair();
    await ctx.prisma.device.create({
      data: { userId: b.id, pushToken: `ExponentPushToken[${b.id}]`, platform: 'ANDROID' },
    });
    await ctx.prisma.user.update({ where: { id: b.id }, data: { language: 'ar' } });
    const sent = () => sender.sent.filter((m) => m.to.includes(b.id));
    await challenge(a, chat, 'CHESS');
    await push.flush();
    expect(sent()).toHaveLength(1);
    expect(sent()[0]!.body).toContain('شطرنج');
    await ctx.prisma.userSettings.update({ where: { userId: b.id }, data: { pushGames: false } });
    await challenge(a, chat, 'LUDO');
    await push.flush();
    expect(sent()).toHaveLength(1);
  });
});

describe('a duel', () => {
  it('takes turns, refuses what the rules refuse, and ends with a result', async () => {
    const { id, first, second, chat } = await started('CONNECT_FOUR');
    const early = await move(second, id, { game: 'CONNECT_FOUR', column: 0 }).expect(409);
    expect(early.body.error.code).toBe('game_not_your_turn');
    await move(first, id, { game: 'CONNECT_FOUR', column: 9 }).expect(400);
    await move(first, id, { game: 'LUDO' }).expect(400);
    const end = await winFour(id, first, second);
    expect(end).toMatchObject({ status: 'FINISHED', active: [], outcome: { reason: 'four_in_a_row' } }); // prettier-ignore
    expect(end.players.find((p: { user: { id: string } }) => p.user.id === first.id).result).toBe('WIN'); // prettier-ignore
    await move(second, id, { game: 'CONNECT_FOUR', column: 1 }).expect(409);
    const card = (await api(first).get(`/chats/${chat}/messages`)).body.items[0].game;
    expect(card).toMatchObject({ status: 'FINISHED', turnUserId: null });
  });

  it('counts for both when it was played, and not when somebody walks off at once', async () => {
    const { id, first, second } = await started('CONNECT_FOUR');
    await winFour(id, first, second);
    const stat = (userId: string) =>
      ctx.prisma.gameStat.findUnique({ where: { userId_type: { userId, type: 'CONNECT_FOUR' } } });
    expect(await stat(first.id)).toMatchObject({ wins: 1, losses: 0 });
    expect(await stat(second.id)).toMatchObject({ wins: 0, losses: 1 });

    const quick = await started('CONNECT_FOUR');
    const given = (await api(quick.a).post(`/games/${quick.id}/resign`).expect(200)).body;
    expect(given).toMatchObject({ status: 'FINISHED', outcome: { reason: 'resigned' } });
    expect(await stat(quick.b.id)).toBeNull();
  });

  it('keeps hidden things on the server', async () => {
    const [a, b, chat] = await pair();
    const { id } = await challenge(a, chat, 'HANGMAN');
    await api(b).post(`/games/${id}/join`).expect(200);
    await move(a, id, { game: 'HANGMAN', word: 'cloud' }).expect(200);
    await move(b, id, { game: 'HANGMAN', word: 'river' }).expect(200);
    const seen = await api(a).get(`/games/${id}`).expect(200);
    expect(seen.text.toUpperCase()).not.toContain('RIVER');
    expect(seen.body.view.myWord).toBe('CLOUD');
  });

  it('lets a chess clock run out even when nobody is looking', async () => {
    const { id, first, second } = await started('CHESS', { clock: 'blitz' });
    await move(first, id, { game: 'CHESS', from: 52, to: 36 }).expect(200);
    const { body } = await move(second, id, { game: 'CHESS', from: 12, to: 28 }).expect(200);
    expect(body.changesIn).toBeGreaterThan(290_000);
    const row = await ctx.prisma.gameSession.findUniqueOrThrow({ where: { id } });
    const state = row.state as { board: { since: number } };
    state.board.since -= 6 * 60_000;
    await ctx.prisma.gameSession.update({ where: { id }, data: { state: state as object } });
    const end = await view(second, id);
    expect(end).toMatchObject({ status: 'FINISHED', outcome: { reason: 'time' } });
    expect(end.outcome.winners).toEqual([end.mySeat]);
  });

  it('signals both players, and only them', async () => {
    const { a, b, id, first, chat } = await started('DOTS_AND_BOXES');
    const listen = async (user: TestUser) => {
      const heard: { type: string; gameId?: string }[] = [];
      const socket = new WebSocket(socketUrl);
      await new Promise((done) => socket.once('open', done));
      socket.on('message', (raw) => heard.push(JSON.parse(raw.toString())));
      socket.send(JSON.stringify({ type: 'auth', token: user.accessToken }));
      await vi.waitFor(() => expect(heard.some((e) => e.type === 'ready')).toBe(true));
      return { heard, socket };
    };
    const [one, two, three] = [
      await listen(a),
      await listen(b),
      await listen(await person('Xena')),
    ];
    await move(first, id, { game: 'DOTS_AND_BOXES', line: 0 }).expect(200);
    for (const { heard } of [one, two])
      await vi.waitFor(() =>
        expect(heard).toContainEqual({
          type: 'game',
          conversationId: chat,
          gameId: id,
          version: 2,
        }),
      );
    expect(three.heard.filter((e) => e.type === 'game')).toEqual([]);
    for (const { socket } of [one, two, three]) socket.close();
  });

  it.each<[GameType, (seat: number) => object]>([
    ['EIGHT_BALL_POOL', () => ({ dx: 0, dy: -1, power: 1 })],
    ['BULLSEYE', () => ({ x: 25, dx: 0, dy: -1, power: 0.6 })],
    ['KNOCKOUT', (seat) => ({ flicks: [{ puck: seat, dx: 1, dy: 1, power: 0.3 }] })],
    ['LUDO', () => ({})],
    ['SCRABBLE', () => ({ pass: true })],
  ])('plays a first move of %s over the API', async (type, make) => {
    const { id, first, game } = await started(type);
    expect(game.view.game).toBe(type);
    const { body } = await move(first, id, { game: type, ...make(game.active[0]) }).expect(200);
    expect(body.status).toBe('ACTIVE');
  });
});

describe('a game for the whole chat', () => {
  it('fills a lobby, starts when its host says so, and pays points', async () => {
    const [[host, b, c, d], chat] = (await group(4)) as [TestUser[], string] as [
      [TestUser, TestUser, TestUser, TestUser],
      string,
    ];
    const { id } = await challenge(host, chat, 'TRIVIA_NIGHT');
    expect((await api(host).post(`/games/${id}/start`).expect(409)).body.error.code).toBe('game_needs_players'); // prettier-ignore
    for (const p of [b, c, d]) await api(p).post(`/games/${id}/join`).expect(200);
    await api(b).post(`/games/${id}/start`).expect(403);
    // Leaving the lobby leaves a gap, which must not confuse the seats.
    await api(b).del(`/games/${id}`).expect(204);
    const game = (await api(host).post(`/games/${id}/start`).expect(200)).body;
    expect(game).toMatchObject({ status: 'ACTIVE', active: [0, 1, 2] });
    expect(game.view).toMatchObject({ round: 0, open: true, right: null });
    const line = (await api(d).get(`/chats/${chat}/messages`)).body.items[0];
    expect(line.system.event).toBe('game_started_TRIVIA_NIGHT');

    // Everybody answers at once; every answer counts.
    const answers = await Promise.all(
      [host, c, d].map((p, choice) => move(p, id, { game: 'TRIVIA_NIGHT', round: 0, choice })),
    );
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200]);
    const closed = await view(host, id);
    expect(closed.view).toMatchObject({ open: false, answered: 3 });
    expect(closed.view.right).not.toBeNull();

    // The rest goes by without anyone; the hourly housekeeping writes the result down.
    const row = await ctx.prisma.gameSession.findUniqueOrThrow({ where: { id } });
    const state = row.state as { board: { closedAt: number } };
    state.board.closedAt -= 3_600_000;
    await ctx.prisma.gameSession.update({ where: { id }, data: { state: state as object } });
    await ctx.app.get(GamesService).tidy(new Date(Date.now() + 2 * 3_600_000));
    expect(await view(c, id)).toMatchObject({ status: 'FINISHED' });
    const stats = await ctx.prisma.gameStat.findMany({
      where: { type: 'TRIVIA_NIGHT', userId: { in: [host.id, c.id, d.id] } },
    });
    expect(stats).toHaveLength(3);
  });
});

describe('leaderboards', () => {
  it('show the five best of my country, without people I blocked', async () => {
    const people = await Promise.all(Array.from({ length: 7 }, (_, i) => person(`Best ${i}`)));
    const abroad = await person('Abroad', abroadId);
    await ctx.prisma.gameStat.createMany({
      data: [...people, abroad].map((p, i) => ({ userId: p.id, type: 'SEQUENCE', wins: 100 + i })),
    });
    const [viewer] = people as [TestUser];
    await ctx.prisma.block.create({ data: { blockerId: viewer.id, blockedId: people[6]!.id } });
    const { body } = await api(viewer).get('/games/leaderboard?type=SEQUENCE').expect(200);
    expect(body.unit).toBe('wins');
    expect(body.items.map((i: { score: number }) => i.score)).toEqual([105, 104, 103, 102, 101]);
    expect(body.items[0]).toMatchObject({ rank: 1, user: { displayName: 'Best 5' } });
    expect((await api(viewer).get('/games/leaderboard?type=HOT_TAKES')).body.unit).toBe('points');
    // The best place is a badge on the profile.
    const profile = (await api(viewer).get(`/users/${people[5]!.id}`).expect(200)).body;
    expect(profile.ranking).toEqual({ type: 'SEQUENCE', rank: 2 });
    expect((await api(viewer).get(`/users/${viewer.id}`)).body.ranking).toBeNull();
  });
});

describe('housekeeping', () => {
  it('calls off what nobody came back to, and empties old boards', async () => {
    const waiting = await pair();
    const open = await challenge(waiting[0], waiting[2], 'CHESS');
    const running = await started('LUDO');
    const day = 24 * 3_600_000;
    await ctx.app.get(GamesService).tidy(new Date(Date.now() + 8 * day));
    expect((await view(running.a, running.id)).status).toBe('CANCELLED');
    expect((await view(waiting[0], open.id)).status).toBe('CHALLENGE_OPEN');
    await ctx.app.get(GamesService).tidy(new Date(Date.now() + 40 * day));
    expect((await view(waiting[0], open.id)).status).toBe('CANCELLED');
    const row = await ctx.prisma.gameSession.findUniqueOrThrow({ where: { id: running.id } });
    expect(row.state).toBeNull();
    expect((await view(running.a, running.id)).view).toBeNull();
  });
});
