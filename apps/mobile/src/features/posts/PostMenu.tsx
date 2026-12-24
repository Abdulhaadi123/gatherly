import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { runsCircle } from '@/features/circles/create-circle';
import { circleKey, type CircleDetail } from '@/features/circles/queries';
import { sayError } from '@/lib/say';
import { DeletePost } from './DeletePost';
import { EditPost } from './EditPost';
import { type Post, reportPost } from './queries';

interface PostMenuProps {
  post: Post;
  onDeleted?: () => void;
  onClose: () => void;
}

/**
 * What can be done with a post: change or delete my own, take one down in a circle I run, report
 * the others. Mount it while it is open.
 */
export function PostMenu({ post, onDeleted, onClose }: PostMenuProps) {
  const { t } = useTranslation();
  const client = useQueryClient();
  // The circle's page has been read by whoever comes from there, which is where one looks after it.
  const circle =
    post.circle && client.getQueryData<CircleDetail>(circleKey(post.circle.id))?.myStatus;
  const runsIt = runsCircle(circle ?? undefined);
  const [chosen, setChosen] = useState<'edit' | 'delete' | 'report' | null>(
    post.isMine || runsIt ? null : 'report',
  );

  async function report() {
    onClose();
    try {
      // No list of reasons here: whoever reviews the post reads it.
      await reportPost(post.id, 'other');
      Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody'));
    } catch (e) {
      sayError(e);
    }
  }

  if (chosen === 'edit') return <EditPost post={post} onClose={onClose} />;
  if (chosen === 'delete')
    return <DeletePost post={post} onDeleted={onDeleted} onClose={onClose} />;
  if (chosen === 'report')
    return (
      <ConfirmDialog
        title={t('posts.reportPost')}
        body={t('posts.reportPostBody')}
        action={t('posts.reportPost')}
        onConfirm={() => void report()}
        onCancel={onClose}
      />
    );
  return (
    <Dialog title={t('posts.options')} body={t('posts.optionsBody')} onClose={onClose}>
      {post.isMine ? (
        <Button
          variant="outlined"
          label={t('posts.edit.title')}
          onPress={() => setChosen('edit')}
        />
      ) : (
        <Button
          variant="outlined"
          label={t('posts.reportPost')}
          onPress={() => setChosen('report')}
        />
      )}
      <Button variant="dangerSoft" label={t('posts.delete')} onPress={() => setChosen('delete')} />
      <Button variant="secondary" label={t('common.cancel')} onPress={onClose} />
    </Dialog>
  );
}
