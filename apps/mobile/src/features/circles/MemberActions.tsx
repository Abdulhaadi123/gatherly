import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { sayError } from '@/lib/say';
import { type CircleMember, useRemoveMember, useSetRole } from './queries';

interface MemberActionsProps {
  circleId: string;
  member: CircleMember;
  /** Only the owner chooses who helps. */
  owner: boolean;
  onClose: () => void;
}

/** What somebody who runs a circle can do about one of its people. Mount it while it is open. */
export function MemberActions({ circleId, member, owner, onClose }: MemberActionsProps) {
  const { t } = useTranslation();
  const setRole = useSetRole(circleId);
  const remove = useRemoveMember(circleId);
  const [removing, setRemoving] = useState(false);
  const { id: userId, displayName: name } = member.user;
  const helps = member.role === 'ADMIN';

  if (removing)
    return (
      <ConfirmDialog
        title={t('circles.manage.removeTitle', { name })}
        body={t('circles.manage.removeBody')}
        action={t('circles.manage.remove')}
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          remove.mutateAsync(userId).catch(sayError);
        }}
      />
    );
  return (
    <ActionSheet
      title={name}
      onClose={onClose}
      actions={[
        owner && {
          icon: helps ? 'shield-outline' : 'shield-checkmark-outline',
          label: t(helps ? 'circles.manage.dropAdmin' : 'circles.manage.makeAdmin'),
          onPress: () => {
            onClose();
            setRole.mutateAsync({ userId, role: helps ? 'MEMBER' : 'ADMIN' }).catch(sayError);
          },
        },
        {
          icon: 'person-remove-outline',
          label: t('circles.manage.remove'),
          danger: true,
          onPress: () => setRemoving(true),
        },
      ]}
    />
  );
}
