import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { VoiceProvider } from './voice-provider.js';
import type { VoiceRoomResponse } from './voice.schemas.js';

/** The app says "still here" every 15 seconds; after three missed ones the place is free. */
const GONE_AFTER_MS = 50_000;
/** A talk ends after an hour, for everybody. The next one can begin right away. */
const TALK_MS = 60 * 60_000;
/** How long someone who was taken out has to wait. */
const REMOVED_S = 15 * 60;

interface Room {
  id: string;
  providerRoom: string;
  maxParticipants: number;
}

const removedKey = (roomId: string, userId: string) => `voice:out:${roomId}:${userId}`;
const present = () => ({ gt: new Date(Date.now() - GONE_AFTER_MS) });
const isOver = (startedAt: Date | null) =>
  startedAt !== null && startedAt.getTime() <= Date.now() - TALK_MS;
/** A seat nobody has used for this long is thrown away. */
const FORGET_AFTER_MS = 10 * 60_000;
const SWEEP_BATCH = 200;

/** The voice room of a circle: who is in it, who may speak, and the way to the sound. */
@Injectable()
export class VoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly summaries: UserSummaryService,
    private readonly provider: VoiceProvider,
    private readonly bus: RealtimeBus,
  ) {}

  async room(userId: string, circleId: string): Promise<VoiceRoomResponse> {
    const isAdmin = await this.member(userId, circleId);
    return this.read(userId, circleId, isAdmin);
  }

  async join(userId: string, circleId: string) {
    const isAdmin = await this.member(userId, circleId);
    const room = await this.prisma.voiceRoom.upsert({
      where: { communityId: circleId },
      create: { communityId: circleId, providerRoom: `circle-${circleId}` },
      update: {},
      select: { id: true, providerRoom: true, maxParticipants: true },
    });
    if (await this.cache.exists(removedKey(room.id, userId)))
      throw new ForbiddenException({
        code: 'voice_removed',
        message: 'An admin took you out of this room. Try again later.',
      });
    const { displayName } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });
    const audio = await this.provider.pass(room.providerRoom, userId, displayName);
    await this.sit(circleId, room, userId, false);
    await this.announce(circleId);
    return { room: await this.read(userId, circleId, isAdmin), audio };
  }

  /** "Still here", with the microphone as it is now. Answers with the room, so it is also the refresh. */
  async here(userId: string, circleId: string, muted: boolean): Promise<VoiceRoomResponse> {
    const isAdmin = await this.member(userId, circleId);
    const before = await this.prisma.voiceParticipant.findFirst({
      where: { userId, room: { communityId: circleId } },
      select: {
        isMuted: true,
        seenAt: true,
        room: {
          select: { id: true, providerRoom: true, maxParticipants: true, startedAt: true },
        },
      },
    });
    if (!before)
      throw new ConflictException({ code: 'voice_left', message: 'You are not in this room.' });
    if (isOver(before.room.startedAt)) {
      const sent = await this.atTheDoor(before.room.id, async (_tx, out) => out);
      await this.sayOver(circleId, before.room.providerRoom, sent);
      throw new ConflictException({ code: 'voice_over', message: 'This talk is over.' });
    }
    // After a long silence the place may be somebody else's: back through the door.
    const wasGone = before.seenAt.getTime() <= Date.now() - GONE_AFTER_MS;
    if (wasGone) await this.sit(circleId, before.room, userId, muted);
    else
      await this.prisma.voiceParticipant.updateMany({
        where: { userId, roomId: before.room.id },
        data: { seenAt: new Date(), isMuted: muted },
      });
    if (wasGone || before.isMuted !== muted) {
      if (!muted) await this.provider.allowMicrophone(before.room.providerRoom, userId, true);
      await this.announce(circleId);
    }
    return this.read(userId, circleId, isAdmin);
  }

  async leave(userId: string, circleId: string): Promise<void> {
    const left = await this.prisma.voiceParticipant.deleteMany({
      where: { userId, room: { communityId: circleId } },
    });
    if (left.count > 0) await this.announce(circleId);
  }

  /** An admin turns somebody's microphone off. They can turn it on again themselves. */
  async mute(adminId: string, circleId: string, userId: string): Promise<void> {
    const room = await this.adminRoom(adminId, circleId);
    const muted = await this.prisma.voiceParticipant.updateMany({
      where: { userId, roomId: room.id },
      data: { isMuted: true },
    });
    if (muted.count === 0) throw notThere();
    await this.provider.allowMicrophone(room.providerRoom, userId, false);
    await this.announce(circleId);
  }

  /** An admin takes somebody out; the door stays closed to them for a while. */
  async remove(adminId: string, circleId: string, userId: string): Promise<void> {
    const room = await this.adminRoom(adminId, circleId);
    const target = await this.prisma.communityMember.findFirst({
      where: { communityId: circleId, userId },
      select: { role: true },
    });
    if (target?.role === 'OWNER')
      throw new ForbiddenException({
        code: 'not_circle_admin',
        message: 'The owner of the circle cannot be taken out.',
      });
    const inside = await this.inside(circleId);
    const removed = await this.prisma.voiceParticipant.deleteMany({
      where: { userId, roomId: room.id },
    });
    if (removed.count === 0) throw notThere();
    await this.cache.setJson(removedKey(room.id, userId), 1, REMOVED_S);
    await this.provider.remove(room.providerRoom, userId);
    this.bus.publish({ userIds: inside, event: { type: 'voice', circleId } });
  }

  /**
   * Throws away the seats of phones that went quiet, and has the media server hang up on them: who
   * is not on our list any more, such as someone who left the circle, does not go on listening.
   */
  async tidy(now = new Date()): Promise<number> {
    let total = 0;
    for (;;) {
      const gone = await this.prisma.voiceParticipant.findMany({
        where: { seenAt: { lt: new Date(now.getTime() - FORGET_AFTER_MS) } },
        take: SWEEP_BATCH,
        select: { userId: true, seenAt: true, room: { select: { providerRoom: true } } },
      });
      for (const { userId, seenAt, room } of gone) {
        // Unless they came back in this very moment.
        const removed = await this.prisma.voiceParticipant.deleteMany({
          where: { userId, seenAt },
        });
        if (removed.count === 0) continue;
        total += 1;
        await this.provider.remove(room.providerRoom, userId);
      }
      if (gone.length < SWEEP_BATCH) return total;
    }
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** Only members come near a voice room. Returns whether this one runs the circle. */
  private async member(userId: string, circleId: string): Promise<boolean> {
    const member = await this.prisma.communityMember.findFirst({
      where: {
        userId,
        communityId: circleId,
        status: 'ACTIVE',
        community: { status: 'APPROVED' },
      },
      select: { role: true },
    });
    if (!member)
      throw new ForbiddenException({
        code: 'members_only',
        message: 'Join this circle to use its voice room.',
      });
    return member.role !== 'MEMBER';
  }

  /** One at a time through the door of a room: the last place is never given twice. */
  private atTheDoor<T>(
    roomId: string,
    act: (tx: Prisma.TransactionClient, sent: string[]) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "voice_rooms" WHERE "id" = ${roomId}::uuid FOR UPDATE`;
      const { startedAt } = await tx.voiceRoom.findUniqueOrThrow({
        where: { id: roomId },
        select: { startedAt: true },
      });
      if (!isOver(startedAt)) return act(tx, []);
      // The hour is up: everybody goes out. Whoever comes to the door first does it for all of them.
      const inside = await tx.voiceParticipant.findMany({
        where: { roomId },
        select: { userId: true },
      });
      await tx.voiceParticipant.deleteMany({ where: { roomId } });
      await tx.voiceRoom.update({ where: { id: roomId }, data: { startedAt: null } });
      return act(
        tx,
        inside.map((p) => p.userId),
      );
    });
  }

  /** Tells the phones and the media server about people whose talk is over. */
  private async sayOver(circleId: string, providerRoom: string, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    this.bus.publish({ userIds, event: { type: 'voice', circleId } });
    await Promise.all(userIds.map((id) => this.provider.remove(providerRoom, id)));
  }

  /** Takes a place in a room, if there is one. The first one in begins a new talk. */
  private async sit(circleId: string, room: Room, userId: string, isMuted: boolean): Promise<void> {
    const sent = await this.atTheDoor(room.id, async (tx, out) => {
      const inside = await tx.voiceParticipant.findMany({
        where: { roomId: room.id, seenAt: present() },
        select: { userId: true },
      });
      const alreadyIn = inside.some((p) => p.userId === userId);
      if (!alreadyIn && inside.length >= room.maxParticipants)
        throw new ConflictException({ code: 'voice_full', message: 'This room is full.' });
      const now = new Date();
      if (inside.length === 0)
        await tx.voiceRoom.update({ where: { id: room.id }, data: { startedAt: now } });
      const seat = { roomId: room.id, isMuted, seenAt: now };
      await tx.voiceParticipant.upsert({
        where: { userId },
        create: { userId, ...seat, joinedAt: now },
        update: alreadyIn ? seat : { ...seat, joinedAt: now },
      });
      return out;
    });
    await this.sayOver(
      circleId,
      room.providerRoom,
      sent.filter((id) => id !== userId),
    );
  }

  private async adminRoom(adminId: string, circleId: string) {
    if (!(await this.member(adminId, circleId)))
      throw new ForbiddenException({
        code: 'not_circle_admin',
        message: 'Only an admin of the circle can do that.',
      });
    const room = await this.prisma.voiceRoom.findUnique({
      where: { communityId: circleId },
      select: { id: true, providerRoom: true },
    });
    if (!room) throw notThere();
    return room;
  }

  private async read(
    userId: string,
    circleId: string,
    isAdmin: boolean,
  ): Promise<VoiceRoomResponse> {
    const room = await this.prisma.voiceRoom.findUnique({
      where: { communityId: circleId },
      select: {
        maxParticipants: true,
        startedAt: true,
        participants: {
          where: { seenAt: present() },
          orderBy: { joinedAt: 'asc' },
          select: { userId: true, isMuted: true },
        },
      },
    });
    const startedAt = room?.startedAt ?? null;
    const inside = room && !isOver(startedAt) ? room.participants : [];
    const people = await this.summaries.summaries(inside.map((p) => p.userId));
    return {
      circleId,
      available: this.provider.available,
      max: room?.maxParticipants ?? 10,
      participants: inside.flatMap((p, place) => {
        const user = people.get(p.userId);
        return user
          ? [{ user, isMuted: p.isMuted, isMe: p.userId === userId, isHost: place === 0 }]
          : [];
      }),
      joined: inside.some((p) => p.userId === userId),
      secondsLeft:
        startedAt && inside.length > 0
          ? Math.max(0, Math.round((startedAt.getTime() + TALK_MS - Date.now()) / 1000))
          : null,
      isAdmin,
    };
  }

  private async inside(circleId: string): Promise<string[]> {
    const rows = await this.prisma.voiceParticipant.findMany({
      where: { room: { communityId: circleId }, seenAt: present() },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  private async announce(circleId: string): Promise<void> {
    const userIds = await this.inside(circleId);
    this.bus.publish({ userIds, event: { type: 'voice', circleId } });
  }
}

const notThere = () =>
  new NotFoundException({ code: 'voice_left', message: 'This person is not in the room.' });
