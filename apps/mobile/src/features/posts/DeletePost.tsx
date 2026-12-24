import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { sayError } from '@/lib/say';
import { type Post, useDeletePost } from './queries';

interface DeletePostProps {
  post: Pick<Post, 'id' | 'isMine'>;
  onDeleted?: () => void;
  onClose: () => void;
}

/** Asks before a post goes: my own, or one in a circle I run. Mount it while it is asking. */
export function DeletePost({ post, onDeleted, onClose }: DeletePostProps) {
  const { t } = useTranslation();
  const remove = useDeletePost();
  return (
    <ConfirmDialog
      backFirst
      title={t('posts.delete')}
      body={t(post.isMine ? 'posts.deleteBody' : 'posts.takeDownBody')}
      action={t('common.delete')}
      onCancel={onClose}
      onConfirm={() => {
        onClose();
        remove.mutateAsync(post.id).then(onDeleted, sayError);
      }}
    />
  );
}
