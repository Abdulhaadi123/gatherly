import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export class SeatTaken extends Error {
  constructor(readonly what: 'event' | 'ticket') {
    super(`no ${what} seat left`);
  }
}

/**
 * Takes one seat, or throws. The check and the increment are one UPDATE, so two people can never
 * both take the last one however close together they ask (docs/SCALABILITY.md).
 */
export async function claimSeat(
  tx: Prisma.TransactionClient,
  eventId: string,
  ticketTypeId: string | null,
): Promise<void> {
  const seat = await tx.$executeRaw`
    UPDATE "events" SET "attendeeCount" = "attendeeCount" + 1
    WHERE "id" = ${eventId}::uuid AND "status" = 'PUBLISHED' AND ("capacity" IS NULL OR "attendeeCount" < "capacity")`;
  if (seat === 0) throw new SeatTaken('event');
  if (!ticketTypeId) return;
  const ticket = await tx.$executeRaw`
    UPDATE "ticket_types" SET "soldCount" = "soldCount" + 1
    WHERE "id" = ${ticketTypeId}::uuid AND ("quantity" IS NULL OR "soldCount" < "quantity")`;
  if (ticket === 0) throw new SeatTaken('ticket');
}

export async function releaseSeat(
  tx: Prisma.TransactionClient,
  eventId: string,
  ticketTypeId: string | null,
): Promise<void> {
  await tx.event.updateMany({
    where: { id: eventId, attendeeCount: { gt: 0 } },
    data: { attendeeCount: { decrement: 1 } },
  });
  if (ticketTypeId)
    await tx.ticketType.updateMany({
      where: { id: ticketTypeId, soldCount: { gt: 0 } },
      data: { soldCount: { decrement: 1 } },
    });
}

/**
 * Makes changes to one person's seat take turns: sending a receipt, giving the seat up and the
 * host's refusal all go through this, so money is never sent for a seat that is being removed.
 */
export async function lockRegistration(tx: Prisma.TransactionClient, id: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "registrations" WHERE "id" = ${id}::uuid FOR UPDATE`;
}

/** Gives up seats whose time to pay has passed with nothing sent. Returns how many. */
export async function releaseOverdueSeats(prisma: PrismaService, eventId: string): Promise<number> {
  const overdue = await prisma.registration.findMany({
    where: {
      eventId,
      status: 'PAYMENT_PENDING',
      paymentDueAt: { lt: new Date() },
      payments: { none: { status: 'SUBMITTED' } },
    },
    select: { id: true, ticketTypeId: true },
    take: 100,
  });
  let released = 0;
  for (const row of overdue) {
    await prisma.$transaction(async (tx) => {
      const moved = await tx.registration.updateMany({
        // A receipt sent meanwhile clears the due time, so this no longer matches.
        where: { id: row.id, status: 'PAYMENT_PENDING', paymentDueAt: { lt: new Date() } },
        data: { status: 'CANCELLED', cancelledAt: new Date(), paymentDueAt: null },
      });
      if (moved.count === 0) return;
      await releaseSeat(tx, eventId, row.ticketTypeId);
      released += 1;
    });
  }
  return released;
}
