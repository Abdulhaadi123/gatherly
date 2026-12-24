import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';

interface WelcomeSheetProps {
  name: string;
  onClose: () => void;
  onInvite: () => void;
  onShare: () => void;
}

/** Shown right after joining: invite friends or share the circle. Mount it while it is open. */
export function WelcomeSheet({ name, onClose, onInvite, onShare }: WelcomeSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      visible
      title={t('circles.welcomeTitle')}
      onClose={onClose}
      footer={<Button label={t('common.done')} variant="secondary" onPress={onClose} />}
    >
      <AppText color="textSecondary">{t('circles.welcomeBody', { name })}</AppText>
      <Button label={t('circles.inviteConnections')} onPress={onInvite} />
      <Button label={t('circles.shareOutside')} variant="secondary" onPress={onShare} />
    </BottomSheet>
  );
}
