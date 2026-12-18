import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { errorKey } from '@/features/auth/errors';
import { REPORT_REASONS, type ReportReason } from '@/features/friends/queries';
import { reportContent } from './queries';

interface ReportSheetProps {
  visible: boolean;
  target: { postId: string; commentId?: string };
  onClose: () => void;
}

/** Pick a reason, send the report, say what happened. Used for posts and comments. */
export function ReportSheet({ visible, target, onClose }: ReportSheetProps) {
  const { t } = useTranslation();
  if (!visible) return null;

  const send = async (reason: ReportReason) => {
    try {
      await reportContent(target, reason);
      Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody'));
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  };

  return (
    <ChoiceSheet
      visible
      title={t('posts.reportTitle')}
      options={REPORT_REASONS.filter((r) => r !== 'fake_profile').map((r) => ({
        id: r,
        label: t(`users.reasons.${r}`),
      }))}
      selected={[]}
      onChange={([reason]) => reason && void send(reason as ReportReason)}
      onClose={onClose}
    />
  );
}
