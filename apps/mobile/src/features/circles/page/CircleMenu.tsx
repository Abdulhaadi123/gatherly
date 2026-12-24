import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { sayError } from '@/lib/say';
import { runsCircle } from '../create-circle';
import { type CircleDetail, useLeaveCircle } from '../queries';

interface CircleMenuProps {
  circle: CircleDetail;
  onShare: () => void;
  onClose: () => void;
}

/** What else can be done with a circle: share it, change it if I run it, or leave it. Mount it while it is open. */
export function CircleMenu({ circle, onShare, onClose }: CircleMenuProps) {
  const { t } = useTranslation();
  const leave = useLeaveCircle();
  const [leaving, setLeaving] = useState(false);
  // The owner cannot walk out of their own circle.
  const mayLeave = circle.myStatus === 'member' || circle.myStatus === 'admin';

  if (leaving)
    return (
      <ConfirmDialog
        title={t('circles.leaveTitle', { name: circle.name })}
        body={t('circles.leaveBody')}
        action={t('circles.leave')}
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          // Said also when this menu is gone by then.
          leave.mutateAsync(circle.id).catch(sayError);
        }}
      />
    );
  return (
    <Dialog title={circle.name} body={t('circles.menuBody')} onClose={onClose}>
      <Button
        variant="outlined"
        label={t('circles.share')}
        onPress={() => {
          onClose();
          onShare();
        }}
      />
      {runsCircle(circle.myStatus) && circle.status === 'APPROVED' ? (
        <Button
          variant="outlined"
          label={t('circles.edit.title')}
          onPress={() => {
            onClose();
            router.push(`/circles/${circle.id}/edit` as Href);
          }}
        />
      ) : null}
      {mayLeave ? (
        <Button variant="dangerSoft" label={t('circles.leave')} onPress={() => setLeaving(true)} />
      ) : null}
      <Button variant="secondary" label={t('common.cancel')} onPress={onClose} />
    </Dialog>
  );
}
