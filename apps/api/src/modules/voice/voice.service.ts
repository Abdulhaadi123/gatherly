import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { VoiceProvider } from './voice-provider.js';
import type { VoiceRoomResponse } from './voice.schemas.js';

/** The app says "still here" every 15 seconds; after three missed ones the place is free. */
const GONE_AFTER_MS = 50_000;
/** How long someone who was taken out has to wait. */
const REMOVED_S = 15 * 60;

const removedKey = (roomId: string, userId: string) => `voice:out:${roomId}:${userId}`;
const present = () => ({ gt: new Date(Date.now() - GONE_AFTER_MS) });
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
    await this.sit(room, userId, true);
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
        room: { select: { id: true, providerRoom: true, maxParticipants: true } },
      },
    });
    if (!before)
      throw new ConflictException({ code: 'voice_left', message: 'You are not in this room.' });
    // After a long silence the place may be somebody else's: back through the door.
    const wasGone = before.seenAt.getTime() <= Date.now() - GONE_AFTER_MS;
    if (wasGone) await this.sit(before.room, userId, muted);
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

  /** Takes a place in a room, if there is one. */
  private async sit(
    room: { id: string; maxParticipants: number },
    userId: string,
    isMuted: boolean,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // One at a time through the door, so the last place is never given twice.
      await tx.$queryRaw`SELECT 1 FROM "voice_rooms" WHERE "id" = ${room.id}::uuid FOR UPDATE`;
      const inside = await tx.voiceParticipant.count({
        where: { roomId: room.id, userId: { not: userId }, seenAt: present() },
      });
      if (inside >= room.maxParticipants)
        throw new ConflictException({ code: 'voice_full', message: 'This room is full.' });
      const now = new Date();
      const seat = { roomId: room.id, isMuted, joinedAt: now, seenAt: now };
      await tx.voiceParticipant.upsert({
        where: { userId },
        create: { userId, ...seat },
        update: seat,
      });
    });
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
        participants: {
          where: { seenAt: present() },
          orderBy: { joinedAt: 'asc' },
          select: { userId: true, isMuted: true },
        },
      },
    });
    const inside = room?.participants ?? [];
    const people = await this.summaries.summaries(inside.map((p) => p.userId));
    return {
      circleId,
      available: this.provider.available,
      max: room?.maxParticipants ?? 10,
      participants: inside.flatMap((p) => {
        const user = people.get(p.userId);
        return user ? [{ user, isMuted: p.isMuted, isMe: p.userId === userId }] : [];
      }),
      joined: inside.some((p) => p.userId === userId),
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
