import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { REPORT_REASONS, type ReportReason } from '@/features/friends/queries';
import { sayError } from '@/lib/say';

interface ReportSheetProps {
  visible: boolean;
  /** A person can be a fake; a post cannot. */
  about?: 'content' | 'person';
  /** Files the report about whatever this sheet was opened for. */
  send: (reason: ReportReason) => Promise<unknown>;
  onClose: () => void;
}

/** Pick a reason, send the report, say what happened. */
export function ReportSheet({ visible, about = 'content', send, onClose }: ReportSheetProps) {
  const { t } = useTranslation();
  if (!visible) return null;

  const report = async (reason: ReportReason) => {
    try {
      await send(reason);
      Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody'));
    } catch (e) {
      sayError(e);
    }
  };

  return (
    <ChoiceSheet
      visible
      title={t(about === 'person' ? 'users.reportTitle' : 'posts.reportTitle')}
      options={REPORT_REASONS.filter((r) => about === 'person' || r !== 'fake_profile').map(
        (r) => ({
          id: r,
          label: t(`users.reasons.${r}`),
        }),
      )}
      selected={[]}
      onChange={([reason]) => reason && void report(reason as ReportReason)}
      onClose={onClose}
    />
  );
}
