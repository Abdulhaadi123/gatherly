import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Env } from '../../config/env.schema.js';
import type { CallStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ChatAccessService } from '../chat/chat-access.service.js';
import { MessagesService } from '../chat/messages.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { PushService } from '../push/push.service.js';
import { pushText } from '../push/push.templates.js';
import type { CallResponse } from './calls.schemas.js';
import { VoiceProvider } from './voice-provider.js';

const RINGS_FOR_MS = 45_000;
/** Both phones died without hanging up: nobody talks for this long. */
const LONGEST_MS = 4 * 3_600_000;
const SWEEP_BATCH = 200;

const callSelect = {
  id: true,
  conversationId: true,
  callerId: true,
  status: true,
  createdAt: true,
  answeredAt: true,
} as const;
interface CallRow {
  id: string;
  conversationId: string;
  callerId: string;
  status: CallStatus;
  createdAt: Date;
  answeredAt: Date | null;
}

const roomOf = (callId: string) => `call-${callId}`;
const rangOut = (call: CallRow, now = Date.now()) =>
  call.status === 'RINGING' && call.createdAt.getTime() <= now - RINGS_FOR_MS;

/** Voice calls between two friends, from their chat. The sound runs over the voice provider. */
@Injectable()
export class CallsService extends RepeatingJob {
  protected readonly everyMs = 30_000;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly messages: MessagesService,
    private readonly connections: ConnectionsService,
    private readonly summaries: UserSummaryService,
    private readonly provider: VoiceProvider,
    private readonly push: PushService,
    private readonly bus: RealtimeBus,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  /** Rings the other person. When they are ringing me at this very moment, that call is answered. */
  async start(userId: string, conversationId: string) {
    const otherId = await this.partner(userId, conversationId);
    if (!this.provider.available)
      throw new ServiceUnavailableException({
        code: 'voice_unavailable',
        message: 'Calls are not open yet.',
      });
    const open = await this.openCall(conversationId);
    if (open?.status === 'RINGING' && !rangOut(open))
      return open.callerId === userId
        ? this.joined(userId, otherId, open)
        : this.answer(userId, open.id);
    // A call left behind by a phone that died makes room for this one.
    if (open) await this.finish(open, open.status === 'RINGING' ? 'MISSED' : 'ENDED');

    let call: CallRow;
    try {
      call = await this.prisma.call.create({
        data: { conversationId, callerId: userId },
        select: callSelect,
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // They pressed the button in the same instant.
      const theirs = await this.openCall(conversationId);
      if (!theirs) throw this.over();
      return theirs.callerId === userId
        ? this.joined(userId, otherId, theirs)
        : this.answer(userId, theirs.id);
    }
    const { displayName } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });
    this.announce(call, [userId, otherId]);
    const muted = await this.prisma.conversationMember.count({
      where: { conversationId, userId: otherId, mutedUntil: { gt: new Date() } },
    });
    if (muted === 0) this.ring(otherId, 'call_incoming', displayName, `/calls/${call.id}`);
    return this.joined(userId, otherId, call);
  }

  async one(userId: string, callId: string): Promise<CallResponse> {
    const { call, otherId } = await this.mine(userId, callId);
    return this.toResponse(userId, otherId, call);
  }

  async answer(userId: string, callId: string) {
    const { call, otherId } = await this.mine(userId, callId);
    if (call.callerId === userId || call.status === 'ACTIVE')
      return this.joined(userId, otherId, call);
    // They may have blocked me, or I them, while it rang.
    await this.partner(userId, call.conversationId);
    if (rangOut(call)) throw this.over();
    const answeredAt = new Date();
    const taken = await this.prisma.call.updateMany({
      where: { id: callId, status: 'RINGING' },
      data: { status: 'ACTIVE', answeredAt },
    });
    if (taken.count === 0) throw this.over();
    const active = { ...call, status: 'ACTIVE' as const, answeredAt };
    this.announce(active, [userId, otherId]);
    return this.joined(userId, otherId, active);
  }

  /** Hangs up, says no, or stops ringing: whichever it is at this moment. */
  async end(userId: string, callId: string): Promise<void> {
    const { call } = await this.mine(userId, callId);
    if (call.status === 'ACTIVE') return this.finish(call, 'ENDED');
    if (call.status === 'RINGING')
      await this.finish(call, call.callerId === userId ? 'MISSED' : 'DECLINED');
  }

  /** Calls nobody answered, and calls nobody hung up. */
  protected async work(now: Date): Promise<number> {
    const stale = await this.prisma.call.findMany({
      where: {
        OR: [
          { status: 'RINGING', createdAt: { lte: new Date(now.getTime() - RINGS_FOR_MS) } },
          { status: 'ACTIVE', createdAt: { lte: new Date(now.getTime() - LONGEST_MS) } },
        ],
      },
      take: SWEEP_BATCH,
      select: callSelect,
    });
    for (const call of stale)
      await this.finish(call, call.status === 'RINGING' ? 'MISSED' : 'ENDED');
    return stale.length;
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** Only friends call each other: a chat with a seller or an introduction is for writing. */
  private async partner(userId: string, conversationId: string): Promise<string> {
    const room = await this.access.room(userId, conversationId);
    const friends = room.otherId ? await this.connections.friendsAmong(userId, [room.otherId]) : [];
    if (!room.otherId || room.closedReason || friends.length === 0)
      throw new ForbiddenException({
        code: 'cannot_call',
        message: 'You can only call people you are connected with.',
      });
    return room.otherId;
  }

  private async mine(userId: string, callId: string): Promise<{ call: CallRow; otherId: string }> {
    const found = await this.prisma.call.findFirst({
      where: { id: callId, conversation: { members: { some: { userId } } } },
      select: {
        ...callSelect,
        conversation: {
          select: { members: { where: { userId: { not: userId } }, select: { userId: true } } },
        },
      },
    });
    const otherId = found?.conversation.members[0]?.userId;
    if (!found || !otherId)
      throw new NotFoundException({ code: 'call_not_found', message: 'This call is over.' });
    const { conversation: _, ...call } = found;
    return { call, otherId };
  }

  private openCall(conversationId: string): Promise<CallRow | null> {
    return this.prisma.call.findFirst({
      where: { conversationId, status: { in: ['RINGING', 'ACTIVE'] } },
      select: callSelect,
    });
  }

  /** Whoever gets here first ends it; the line in the chat is written once. */
  private async finish(call: CallRow, status: 'ENDED' | 'MISSED' | 'DECLINED'): Promise<void> {
    const endedAt = new Date();
    const ended = await this.prisma.call.updateMany({
      where: { id: call.id, status: call.status },
      data: { status, endedAt },
    });
    if (ended.count === 0) return;
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId: call.conversationId },
      select: { userId: true, user: { select: { displayName: true } } },
    });
    const ids = members.map((m) => m.userId);
    this.announce({ ...call, status }, ids);
    await Promise.all(ids.map((id) => this.provider.remove(roomOf(call.id), id)));
    await this.messages.system(call.conversationId, call.callerId, `call_${status.toLowerCase()}`, {
      durationMs: call.answeredAt ? endedAt.getTime() - call.answeredAt.getTime() : undefined,
    });
    if (status !== 'MISSED') return;
    const called = ids.find((id) => id !== call.callerId);
    const caller = members.find((m) => m.userId === call.callerId);
    if (called && caller)
      this.ring(called, 'call_missed', caller.user.displayName, `/chats/${call.conversationId}`);
  }

  private ring(userId: string, type: string, person: string, route: string): void {
    this.push.send({
      userIds: [userId],
      category: 'messages',
      content: (language) => ({ title: person, body: pushText(type, { person }, language) }),
      data: { route },
    });
  }

  private announce(call: CallRow, userIds: string[]): void {
    this.bus.publish({
      userIds,
      event: { type: 'call', callId: call.id, conversationId: call.conversationId },
    });
  }

  private async joined(userId: string, otherId: string, call: CallRow) {
    if (call.status !== 'RINGING' && call.status !== 'ACTIVE') throw this.over();
    const { displayName } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });
    return {
      call: await this.toResponse(userId, otherId, call),
      audio: await this.provider.pass(roomOf(call.id), userId, displayName),
    };
  }

  private async toResponse(userId: string, otherId: string, call: CallRow): Promise<CallResponse> {
    const other = (await this.summaries.summaries([otherId])).get(otherId);
    if (!other)
      throw new NotFoundException({ code: 'call_not_found', message: 'This call is over.' });
    return {
      id: call.id,
      conversationId: call.conversationId,
      status: rangOut(call) ? 'MISSED' : call.status,
      isMine: call.callerId === userId,
      other,
      createdAt: call.createdAt.toISOString(),
      answeredAt: call.answeredAt?.toISOString() ?? null,
    };
  }

  private over() {
    return new ConflictException({ code: 'call_over', message: 'This call is over.' });
  }
}
