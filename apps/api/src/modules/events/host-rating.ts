import type { Prisma } from '../../generated/prisma/client.js';

/**
 * Adds a host's reviews up again after one was written or taken down, inside the same transaction. The
 * result is kept on the person, so profiles and the top-rated badge never have to add anything up.
 */
export async function refreshHostRating(
  tx: Prisma.TransactionClient,
  hostId: string,
): Promise<void> {
  const total = await tx.eventReview.aggregate({
    where: { hostId },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await tx.user.update({
    where: { id: hostId },
    data: {
      hostRatingAvg: Math.round((total._avg.rating ?? 0) * 100) / 100,
      hostRatingCount: total._count._all,
    },
    select: { id: true },
  });
}

/** Locks the host's row, so that two changes at once cannot leave a stale average behind. */
export const lockHost = (tx: Prisma.TransactionClient, hostId: string) =>
  tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${hostId}::uuid FOR UPDATE`;
