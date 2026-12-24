import type { Prisma } from '../../generated/prisma/client.js';

/** Opens a refund for every verified payment of a cancelled event: the host agreed to that. */
export async function openRefunds(tx: Prisma.TransactionClient, eventId: string): Promise<void> {
  const paid = await tx.payment.findMany({
    where: { eventId, status: 'VERIFIED', refunds: { none: { status: { not: 'REJECTED' } } } },
    select: { id: true, userId: true },
  });
  if (paid.length > 0)
    await tx.refundRequest.createMany({
      data: paid.map((p) => ({ paymentId: p.id, userId: p.userId, reason: 'event_cancelled' })),
      // Someone asking for their money at this very moment already has one.
      skipDuplicates: true,
    });
}
