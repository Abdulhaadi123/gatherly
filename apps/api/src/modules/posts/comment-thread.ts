import type { Prisma } from '../../generated/prisma/client.js';
import type { BlocksService } from '../friends/blocks.service.js';

/** Which comments a viewer may see. A block hides named comments only; hiding anonymous ones would unmask them. */
export const visibleComment = (viewerId: string, blocks: BlocksService) =>
  ({
    deletedAt: null,
    author: { status: 'ACTIVE' },
    OR: [{ isAnonymous: true }, { author: blocks.visibleTo(viewerId) }],
  }) satisfies Prisma.CommentWhereInput;

/** Removes a comment's replies along with it and keeps the post's count right. */
export async function removeReplies(
  tx: Prisma.TransactionClient,
  commentId: string,
  postId: string,
): Promise<void> {
  const replies = await tx.comment.updateMany({
    where: { parentId: commentId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  await tx.post.update({
    where: { id: postId },
    data: { commentCount: { decrement: 1 + replies.count } },
    select: { id: true },
  });
}
