import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { type PublicProfile, reportUser, useBlock, useRemoveConnection } from './queries';

type Step = 'menu' | 'report' | 'block';

interface MemberMenuProps {
  person: PublicProfile;
  onClose: () => void;
}

/** What I can do about somebody: end the connection, report them, block them. Mount it while it is open. */
export function MemberMenu({ person, onClose }: MemberMenuProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('menu');
  const block = useBlock();
  const remove = useRemoveConnection();
  const { connectionId, state } = person.relationship;

  if (step === 'report')
    return (
      <ReportSheet
        visible
        about="person"
        send={(reason) => reportUser(person.id, reason)}
        onClose={onClose}
      />
    );
  if (step === 'block')
    return (
      <ConfirmDialog
        title={t('users.blockTitle', { name: person.displayName })}
        body={t('users.blockBody')}
        action={t('users.block')}
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          // Also when this menu is gone by then. What went wrong is said by the hook.
          block
            .mutateAsync(person.id)
            .then(() => router.back())
            .catch(() => undefined);
        }}
      />
    );
  return (
    <ActionSheet
      title={t('users.more')}
      onClose={onClose}
      actions={[
        state === 'connected' &&
          connectionId !== null && {
            icon: 'person-remove-outline',
            label: t('friends.remove'),
            disabled: remove.isPending,
            onPress: () => remove.mutate(connectionId, { onSuccess: onClose }),
          },
        { icon: 'flag-outline', label: t('users.report'), onPress: () => setStep('report') },
        {
          icon: 'ban-outline',
          label: t('users.block'),
          danger: true,
          onPress: () => setStep('block'),
        },
      ]}
    />
  );
}
