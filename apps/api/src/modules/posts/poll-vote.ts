import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';

interface Ballot {
  id: string;
  allowMultiple: boolean;
  options: { id: string }[];
}

/**
 * Replaces one person's vote in a poll with `chosen` (none = take it back), keeping the option
 * counters right. Used by polls on posts and in chats; call it inside a transaction.
 */
export async function castVote(
  tx: Prisma.TransactionClient,
  userId: string,
  poll: Ballot,
  chosen: string[],
): Promise<void> {
  const valid = new Set(poll.options.map((o) => o.id));
  if (chosen.some((id) => !valid.has(id)) || (!poll.allowMultiple && chosen.length > 1))
    throw new BadRequestException({
      code: 'invalid_vote',
      message: 'Choose from the options of this poll.',
    });

  // Votes on one poll take turns, so "what did I vote before" and the counters always agree.
  await tx.$queryRaw`SELECT 1 FROM "polls" WHERE "id" = ${poll.id}::uuid FOR UPDATE`;
  const mine = await tx.pollVote.findMany({
    where: { userId, option: { pollId: poll.id } },
    select: { optionId: true },
  });
  const before = new Set(mine.map((v) => v.optionId));
  const removed = [...before].filter((id) => !chosen.includes(id));
  const added = chosen.filter((id) => !before.has(id));

  if (removed.length > 0) {
    await tx.pollVote.deleteMany({ where: { userId, optionId: { in: removed } } });
    await tx.pollOption.updateMany({
      where: { id: { in: removed } },
      data: { voteCount: { decrement: 1 } },
    });
  }
  if (added.length > 0) {
    await tx.pollVote.createMany({ data: added.map((optionId) => ({ optionId, userId })) });
    await tx.pollOption.updateMany({
      where: { id: { in: added } },
      data: { voteCount: { increment: 1 } },
    });
  }
}
