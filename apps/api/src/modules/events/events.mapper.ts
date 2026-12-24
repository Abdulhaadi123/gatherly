import type { Prisma, RegistrationStatus } from '../../generated/prisma/client.js';
import type { UserSummary } from '../directory/user-summary.service.js';
import type { EventCard, MyEventStatus } from './events.schemas.js';

/** What an event card needs from the database to be shown to `viewerId`, in one query. */
export const eventSelect = (viewerId: string) =>
  ({
    id: true,
    hostId: true,
    isHostless: true,
    title: true,
    category: true,
    coverKey: true,
    startsAt: true,
    endsAt: true,
    areaText: true,
    audience: true,
    isPaid: true,
    capacity: true,
    attendeeCount: true,
    isFeatured: true,
    featuredUntil: true,
    status: true,
    city: { select: { id: true, name: true, nameAr: true } },
    community: { select: { id: true, name: true } },
    skill: { select: { id: true, nameEn: true, nameAr: true } },
    ticketTypes: { select: { priceMinor: true }, orderBy: { priceMinor: 'asc' }, take: 1 },
    registrations: { where: { userId: viewerId }, select: { status: true } },
    coHosts: { where: { userId: viewerId, status: 'JOINED' }, select: { userId: true } },
  }) satisfies Prisma.EventSelect;
export type EventRow = Prisma.EventGetPayload<{ select: ReturnType<typeof eventSelect> }>;

/** APPROVED is not used: an approved paid seat waits as PAYMENT_PENDING. */
export const registrationStatus = (status: RegistrationStatus) =>
  status === 'APPROVED'
    ? ('payment_pending' as const)
    : (status.toLowerCase() as Lowercase<Exclude<RegistrationStatus, 'APPROVED'>>);

/** Nothing flips rows to ENDED on a timer: an event is over as soon as its end has passed. */
export const statusAt = (row: { status: EventRow['status']; endsAt: Date }, now: number) =>
  row.status === 'PUBLISHED' && row.endsAt.getTime() <= now ? 'ENDED' : row.status;

export function toCard(
  row: EventRow,
  context: {
    viewerId: string;
    host: UserSummary | null;
    coverUrl: string;
    now: number;
    rating: EventCard['rating'];
    quote: string | null;
    pendingCount: number;
  },
): EventCard {
  const mine = row.registrations[0];
  const myStatus: MyEventStatus =
    row.hostId === context.viewerId
      ? 'host'
      : row.coHosts.length > 0
        ? 'cohost'
        : mine
          ? registrationStatus(mine.status)
          : 'none';
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    coverUrl: context.coverUrl,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    area: row.areaText,
    city: row.city,
    circle: row.community,
    host: context.host,
    isHostless: row.isHostless,
    audience: row.audience,
    isPaid: row.isPaid,
    fromPriceMinor: row.isPaid ? (row.ticketTypes[0]?.priceMinor ?? null) : null,
    capacity: row.capacity,
    attendeeCount: row.attendeeCount,
    pendingCount: context.pendingCount,
    isFeatured: row.isFeatured && (!row.featuredUntil || row.featuredUntil.getTime() > context.now),
    status: statusAt(row, context.now),
    myStatus,
    rating: context.rating,
    quote: context.quote,
    skill: row.skill && { id: row.skill.id, name: row.skill.nameEn, nameAr: row.skill.nameAr },
  };
}
