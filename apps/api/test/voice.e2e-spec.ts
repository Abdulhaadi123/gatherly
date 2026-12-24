import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { activeUser, circleOf, type TestUser } from './support/helpers.js';
import { createTestContext, type TestContext } from './support/test-app.js';

// The configuration is read while the app is imported, so this has to come before the imports.
vi.hoisted(() => {
  process.env.VOICE_PROVIDER = 'demo';
});

let ctx: TestContext;
let cityId: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.prisma.city.findFirstOrThrow({ where: { name: 'Multan' } })).id;
});
afterAll(() => ctx.close());

const call = (u: TestUser, circle: string) => ({
  room: () => ctx.http().get(`/v1/circles/${circle}/voice`).set(u.auth),
  join: () => ctx.http().post(`/v1/circles/${circle}/voice/join`).set(u.auth),
  here: (muted: boolean) =>
    ctx.http().put(`/v1/circles/${circle}/voice/me`).set(u.auth).send({ muted }),
  leave: () => ctx.http().delete(`/v1/circles/${circle}/voice/me`).set(u.auth),
  mute: (id: string) =>
    ctx.http().post(`/v1/circles/${circle}/voice/participants/${id}/mute`).set(u.auth),
  remove: (id: string) =>
    ctx.http().delete(`/v1/circles/${circle}/voice/participants/${id}`).set(u.auth),
});

const circle = (size: number) => circleOf(ctx, cityId, size);

describe('the voice room of a circle', () => {
  it('is for members, starts empty, and shows who is in it', async () => {
    const [[owner, member], id] = (await circle(2)) as [[TestUser, TestUser], string];
    const outsider = await activeUser(ctx, 'Outsider');
    expect((await call(outsider, id).room().expect(403)).body.error.code).toBe('members_only');
    await call(outsider, id).join().expect(403);
    const empty = (await call(member, id).room().expect(200)).body;
    expect(empty).toMatchObject({ available: true, max: 10, participants: [], joined: false, isAdmin: false }); // prettier-ignore

    const joined = (await call(member, id).join().expect(200)).body;
    expect(joined.audio).toBeNull();
    expect(joined.room).toMatchObject({ joined: true, participants: [{ isMuted: false, isMe: true, isHost: true }] }); // prettier-ignore
    const quiet = (await call(member, id).here(true).expect(200)).body;
    expect(quiet.participants[0].isMuted).toBe(true);
    expect((await call(owner, id).room()).body).toMatchObject({ isAdmin: true, joined: false });
    await call(member, id).leave().expect(204);
    expect((await call(owner, id).room()).body.participants).toEqual([]);
    expect((await call(member, id).here(true).expect(409)).body.error.code).toBe('voice_left');
  });

  it('has ten places, also when eleven people come at once', async () => {
    const [people, id] = await circle(12);
    const results = await Promise.all(
      people.slice(0, 11).map((p) =>
        call(p, id)
          .join()
          .then((r) => r.status),
      ),
    );
    expect(results.filter((s) => s === 200)).toHaveLength(10);
    expect(results.filter((s) => s === 409)).toHaveLength(1);
    // A phone that went quiet frees its place, and the hourly sweep forgets it.
    const gone = await ctx.prisma.voiceParticipant.findFirstOrThrow({
      where: { room: { communityId: id } },
    });
    await ctx.prisma.voiceParticipant.update({
      where: { userId: gone.userId },
      data: { seenAt: new Date(Date.now() - 2 * 3_600_000) },
    });
    await call(people[11]!, id).join().expect(200);
    expect((await call(people[11]!, id).room()).body.participants).toHaveLength(10);
    const swept = await ctx.app.get(MaintenanceService).sweep();
    expect(swept.voiceSeats).toBe(1);
  }, 60_000);

  it('does not let someone back in over the limit after a long silence', async () => {
    const [people, id] = await circle(11);
    for (const p of people.slice(0, 10)) await call(p, id).join().expect(200);
    const quiet = people[0]!;
    await ctx.prisma.voiceParticipant.update({
      where: { userId: quiet.id },
      data: { seenAt: new Date(Date.now() - 60_000) },
    });
    await call(people[10]!, id).join().expect(200);
    expect((await call(quiet, id).here(true).expect(409)).body.error.code).toBe('voice_full');
    await call(people[10]!, id).leave().expect(204);
    const back = (await call(quiet, id).here(false).expect(200)).body;
    expect(back.participants).toHaveLength(10);
    expect(back.joined).toBe(true);
  }, 60_000);

  it('lasts an hour, and then a new talk can begin', async () => {
    const [[owner, member, third], id] = (await circle(3)) as [TestUser[], string] as [
      [TestUser, TestUser, TestUser],
      string,
    ];
    expect((await call(owner, id).room()).body.secondsLeft).toBeNull();
    await call(member, id).join().expect(200);
    const begun = (await call(owner, id).join().expect(200)).body.room;
    expect(begun.secondsLeft).toBeGreaterThan(3590);
    // The first one in is the host, and stays it when their phone joins again.
    const again = (await call(member, id).join().expect(200)).body.room;
    expect(
      again.participants.map((p: { user: { id: string }; isHost: boolean }) => [
        p.user.id,
        p.isHost,
      ]),
    ).toEqual([
      [member.id, true],
      [owner.id, false],
    ]);

    const hourAgo = () =>
      ctx.prisma.voiceRoom.update({
        where: { communityId: id },
        data: { startedAt: new Date(Date.now() - 3_600_000) },
      });
    await hourAgo();
    expect((await call(third, id).room()).body).toMatchObject({
      participants: [],
      secondsLeft: null,
    });
    expect((await call(owner, id).here(false).expect(409)).body.error.code).toBe('voice_over');
    // It ended for everybody at once.
    expect((await call(member, id).here(false).expect(409)).body.error.code).toBe('voice_left');

    await call(member, id).join().expect(200);
    await hourAgo();
    // Coming in when the hour is up begins the next talk, without those who were still sitting there.
    const next = (await call(third, id).join().expect(200)).body.room;
    expect(next.participants).toHaveLength(1);
    expect(next.participants[0]).toMatchObject({ isMe: true, isHost: true });
    expect(next.secondsLeft).toBeGreaterThan(3590);
  });

  it('is one room at a time', async () => {
    const [[a], one] = (await circle(1)) as [[TestUser], string];
    const [[b], two] = (await circle(1)) as [[TestUser], string];
    await ctx.prisma.communityMember.create({
      data: { communityId: two, userId: a.id, role: 'MEMBER', status: 'ACTIVE' },
    });
    await call(a, one).join().expect(200);
    await call(a, two).join().expect(200);
    expect((await call(a, one).room()).body.participants).toEqual([]);
    expect((await call(b, two).room()).body.participants).toHaveLength(1);
  });

  it('lets an admin mute and take people out, and nobody else', async () => {
    const [[owner, member, third], id] = (await circle(3)) as [TestUser[], string] as [
      [TestUser, TestUser, TestUser],
      string,
    ];
    for (const p of [owner, member, third]) await call(p, id).join().expect(200);
    await call(member, id).here(false).expect(200);
    await call(third, id).mute(member.id).expect(403);
    await call(owner, id).mute(member.id).expect(204);
    const muted = (await call(owner, id).room()).body.participants;
    expect(muted.find((p: { user: { id: string } }) => p.user.id === member.id).isMuted).toBe(true);
    await call(owner, id).remove(member.id).expect(204);
    expect((await call(member, id).join().expect(403)).body.error.code).toBe('voice_removed');
    await call(owner, id).remove(member.id).expect(404);
    await call(owner, id).remove(owner.id).expect(403);
  });
});
