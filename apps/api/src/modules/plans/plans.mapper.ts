import type { Prisma } from '../../generated/prisma/client.js';
import type { UserSummaryService } from '../directory/user-summary.service.js';
import type { MyPlanStatus, PlanResponse } from './plans.schemas.js';

/** What a plan needs from the database to be shown to `viewerId`, in one query. */
export const planSelect = (viewerId: string) =>
  ({
    id: true,
    authorId: true,
    kind: true,
    activityKey: true,
    activityCustom: true,
    skillMode: true,
    title: true,
    coverKey: true,
    friendsCount: true,
    friendsOnly: true,
    firstTimersWelcome: true,
    plannedFor: true,
    areaText: true,
    status: true,
    expiresAt: true,
    closedAt: true,
    commentCount: true,
    createdAt: true,
    city: { select: { id: true, name: true, nameAr: true } },
    community: { select: { id: true, name: true } },
    skill: { select: { id: true, nameEn: true, nameAr: true } },
    participants: { where: { userId: viewerId }, select: { status: true } },
    taggedFriends: { where: { userId: viewerId }, select: { status: true } },
  }) satisfies Prisma.PlanSelect;
export type PlanRow = Prisma.PlanGetPayload<{ select: ReturnType<typeof planSelect> }>;

type People = Awaited<ReturnType<UserSummaryService['summaries']>>;
type Person = NonNullable<ReturnType<People['get']>>;

const STATUS = { REQUESTED: 'requested', JOINED: 'joined', DECLINED: 'declined' } as const;

function myStatus(row: PlanRow, viewerId: string): MyPlanStatus {
  if (row.authorId === viewerId) return 'author';
  const mine = row.participants[0];
  return mine ? STATUS[mine.status] : 'none';
}

export function toPlan(
  row: PlanRow,
  context: {
    viewerId: string;
    author: Person;
    coverUrl: string | null;
    now: number;
    counts: { joined: number; requested: number };
  },
): PlanResponse {
  const isSkill = row.kind === 'SKILL_EXCHANGE';
  // Nothing flips rows to EXPIRED on a timer: a plan is over as soon as its time is up.
  const status =
    row.status === 'ACTIVE' && row.expiresAt.getTime() <= context.now ? 'EXPIRED' : row.status;
  return {
    id: row.id,
    kind: row.kind,
    activity: isSkill ? null : (row.activityKey as PlanResponse['activity']),
    activityCustom: row.activityCustom,
    skill: row.skill
      ? { id: row.skill.id, name: row.skill.nameEn, nameAr: row.skill.nameAr }
      : null,
    skillMode: row.skillMode,
    title: row.title,
    coverUrl: context.coverUrl,
    author: context.author,
    friendsCount: row.friendsCount,
    friendsOnly: row.friendsOnly,
    firstTimersWelcome: row.firstTimersWelcome,
    day: row.plannedFor ? row.plannedFor.toISOString().slice(0, 10) : null,
    area: row.areaText,
    city: row.city,
    circle: row.community,
    status,
    isOpen: status === 'ACTIVE' && row.closedAt === null,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    joinedCount: context.counts.joined,
    interestedCount: context.counts.joined + context.counts.requested,
    commentCount: row.commentCount,
    myStatus: myStatus(row, context.viewerId),
    taggedMe: row.taggedFriends[0]?.status === 'REQUESTED',
  };
}
