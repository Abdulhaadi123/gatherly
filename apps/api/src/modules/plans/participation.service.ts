import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CursorQuery } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PlanProgressService } from './plan-progress.service.js';
import { PlanReplyMailService } from './plan-reply-mail.service.js';
import { PlansService } from './plans.service.js';
import type { MyPlanStatus } from './plans.schemas.js';

const STATUS = { REQUESTED: 'requested', JOINED: 'joined', DECLINED: 'declined' } as const;
const DAY_MS = 86_400_000;

const noRequest = () =>
  new NotFoundException({ code: 'request_not_found', message: 'This request is no longer there.' });

/** Asking to join a plan, the author's answer, and a tagged friend's answer. */
@Injectable()
export class ParticipationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: PlansService,
    private readonly summaries: UserSummaryService,
    private readonly reports: ReportsService,
    private readonly notifications: NotificationsService,
    private readonly replyMail: PlanReplyMailService,
    private readonly progress: PlanProgressService,
  ) {}

  /** Ask to join. Idempotent: asking again reports where the request stands. */
  async join(userId: string, planId: string): Promise<{ myStatus: MyPlanStatus }> {
    const plan = await this.plans.assertVisible(userId, planId);
    if (plan.authorId === userId) return { myStatus: 'author' };
    if (plan.status !== 'ACTIVE' || plan.expiresAt.getTime() <= Date.now())
      throw new ConflictException({ code: 'plan_over', message: 'This plan is over.' });

    if (plan.closedAt || !(await this.ask(userId, planId))) {
      const mine = await this.prisma.planParticipant.findUnique({
        where: { planId_userId: { planId, userId } },
        select: { status: true },
      });
      if (!mine)
        throw new ConflictException({
          code: 'plan_closed',
          message: 'This plan takes no more answers.',
        });
      return { myStatus: STATUS[mine.status] };
    }

    const { displayName } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });
    // Ask, take back, ask again must not buzz the author each time.
    await this.notifications.notifyOnceSafely(
      plan.authorId,
      {
        type: 'plan_join_request',
        data: { route: `/plans/${planId}`, person: displayName, name: plan.title },
      },
      { key: `plan_join:${planId}:${userId}`, withinMs: DAY_MS },
    );
    this.replyMail.send({
      kind: 'join',
      planId,
      authorId: plan.authorId,
      plan: plan.title,
      person: displayName,
    });
    await this.progress.countSafely(userId);
    return { myStatus: 'requested' };
  }

  /**
   * Puts them in line for the author's answer. False when they already are, or were answered: a "no"
   * stays a no. Whoever calls this has checked that the plan is open and tells the author.
   */
  async ask(
    userId: string,
    planId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const added = await db.planParticipant.createMany({
      data: [{ planId, userId }],
      skipDuplicates: true,
    });
    return added.count === 1;
  }

  /** Swipe past a plan: the deck does not offer it again. Idempotent. */
  async skip(userId: string, planId: string): Promise<void> {
    await this.plans.assertVisible(userId, planId);
    await this.prisma.planSkip.createMany({ data: [{ userId, planId }], skipDuplicates: true });
  }

  /** Bring every swiped-past plan back into the deck. */
  async resetSkips(userId: string): Promise<void> {
    await this.prisma.planSkip.deleteMany({ where: { userId } });
  }

  /** Take back a request, or leave a plan. A "no" from the author stays a no. */
  async leave(userId: string, planId: string): Promise<{ myStatus: MyPlanStatus }> {
    await this.prisma.$transaction([
      this.prisma.planParticipant.deleteMany({
        where: { planId, userId, status: { in: ['REQUESTED', 'JOINED'] } },
      }),
      // A tagged friend who leaves comes off the "coming with them" names too.
      this.prisma.planTaggedFriend.updateMany({
        where: { planId, userId, status: 'JOINED' },
        data: { status: 'DECLINED' },
      }),
    ]);
    const mine = await this.prisma.planParticipant.findUnique({
      where: { planId_userId: { planId, userId } },
      select: { status: true },
    });
    return { myStatus: mine ? STATUS[mine.status] : 'none' };
  }

  async requests(userId: string, planId: string, query: CursorQuery) {
    await this.assertAuthor(userId, planId);
    const rows = await this.prisma.planParticipant.findMany({
      where: { planId, status: 'REQUESTED' },
      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
      take: query.limit + 1,
      ...(query.cursor
        ? { cursor: { planId_userId: { planId, userId: query.cursor } }, skip: 1 }
        : {}),
      select: { userId: true, createdAt: true },
    });
    const slice = rows.slice(0, query.limit);
    const people = await this.summaries.summaries(slice.map((r) => r.userId));
    return {
      items: slice.flatMap((r) => {
        const user = people.get(r.userId);
        return user ? [{ user, requestedAt: r.createdAt.toISOString() }] : [];
      }),
      nextCursor: rows.length > query.limit ? (slice.at(-1)?.userId ?? null) : null,
    };
  }

  async decide(
    authorId: string,
    planId: string,
    targetId: string,
    decision: 'accept' | 'decline',
  ): Promise<{ myStatus: MyPlanStatus }> {
    const plan = await this.assertAuthor(authorId, planId);
    const status = decision === 'accept' ? 'JOINED' : 'DECLINED';
    const moved = await this.prisma.planParticipant.updateMany({
      where: { planId, userId: targetId, status: 'REQUESTED' },
      data: { status },
    });
    if (moved.count === 0) throw noRequest();
    // A "no" is not announced; the person simply sees the plan is not taking them.
    if (decision === 'accept')
      await this.notifications.notifySafely(targetId, {
        type: 'plan_request_accepted',
        data: { route: `/plans/${planId}`, name: plan.title },
      });
    return { myStatus: STATUS[status] };
  }

  /**
   * A tagged friend says whether they are coming. Yes puts their name on the plan and puts them in
   * it like anyone accepted: counted, and in the plan chat.
   */
  async answerTag(
    userId: string,
    planId: string,
    decision: 'accept' | 'decline',
  ): Promise<{ myStatus: MyPlanStatus }> {
    const plan = await this.plans.assertVisible(userId, planId);
    const status = decision === 'accept' ? 'JOINED' : 'DECLINED';
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.planTaggedFriend.updateMany({
        where: { planId, userId, status: 'REQUESTED' },
        data: { status },
      });
      if (moved.count === 0) throw noRequest();
      if (decision === 'accept')
        await tx.planParticipant.upsert({
          where: { planId_userId: { planId, userId } },
          create: { planId, userId, status: 'JOINED' },
          update: { status: 'JOINED' },
        });
    });
    if (decision === 'accept') {
      const { displayName } = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { displayName: true },
      });
      await this.notifications.notifySafely(plan.authorId, {
        type: 'plan_tag_accepted',
        data: { route: `/plans/${planId}`, person: displayName, name: plan.title },
      });
    }
    return { myStatus: STATUS[status] };
  }

  async report(userId: string, planId: string, reason: string, details?: string): Promise<void> {
    const plan = await this.plans.assertVisible(userId, planId);
    if (plan.authorId === userId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report your own plan.',
      });
    await this.reports.file(userId, 'PLAN', planId, reason, details);
  }

  private async assertAuthor(userId: string, planId: string) {
    const plan = await this.plans.assertVisible(userId, planId);
    if (plan.authorId !== userId)
      throw new ForbiddenException({
        code: 'not_plan_author',
        message: 'Only the person who made this plan can do that.',
      });
    return plan;
  }
}
