import type { Prisma } from '../../generated/prisma/client.js';
import type { BlocksService } from '../friends/blocks.service.js';

/** What a conversation hangs from. The key is the column, so it can be used in a query as it is. */
export type CommentTarget = { postId: string } | { planId: string };

/** Which comments a viewer may see. A block hides named comments only; hiding anonymous ones would unmask them. */
export const visibleComment = (viewerId: string, blocks: BlocksService) =>
  ({
    deletedAt: null,
    author: { status: 'ACTIVE' },
    OR: [{ isAnonymous: true }, { author: blocks.visibleTo(viewerId) }],
  }) satisfies Prisma.CommentWhereInput;

/** Keeps the number shown on the post or plan in step with its comments. */
export async function changeCount(
  tx: Prisma.TransactionClient,
  target: CommentTarget,
  by: number,
): Promise<void> {
  const data = { commentCount: { increment: by } };
  const select = { id: true } as const;
  if ('postId' in target) await tx.post.update({ where: { id: target.postId }, data, select });
  else await tx.plan.update({ where: { id: target.planId }, data, select });
}

/** Removes the replies of a comment that was just removed, and counts all of them out. */
export async function removeReplies(
  tx: Prisma.TransactionClient,
  commentId: string,
  target: CommentTarget,
): Promise<void> {
  const replies = await tx.comment.updateMany({
    where: { parentId: commentId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  await changeCount(tx, target, -(1 + replies.count));
}
