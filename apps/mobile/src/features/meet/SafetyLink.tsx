import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import {
  REPORT_REASONS,
  type ReportReason,
  reportUser,
  useBlock,
} from '@/features/friends/queries';
import { say, sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';

/** "Block or report" at the end of a Meet profile. `onGone` runs once they are blocked. */
export function SafetyLink({ id, name, onGone }: { id: string; name: string; onGone: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const block = useBlock();
  const [reporting, setReporting] = useState(false);

  async function report(reason: ReportReason) {
    try {
      await reportUser(id, reason);
      say(t('users.reported'));
    } catch (e) {
      sayError(e);
    }
  }

  const confirmBlock = () =>
    Alert.alert(t('users.blockTitle', { name }), t('users.blockBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('users.block'),
        style: 'destructive',
        onPress: () => block.mutate(id, { onSuccess: onGone }),
      },
    ]);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        style={styles.link}
        onPress={() =>
          Alert.alert(name, undefined, [
            { text: t('users.report'), onPress: () => setReporting(true) },
            { text: t('users.block'), style: 'destructive', onPress: confirmBlock },
            { text: t('common.cancel'), style: 'cancel' },
          ])
        }
      >
        <Ionicons name="shield-outline" size={18} color={colors.textSecondary} />
        <AppText variant="bodyStrong" color="textSecondary">
          {t('meet.card.report')}
        </AppText>
      </Pressable>
      <ChoiceSheet
        visible={reporting}
        title={t('users.reportTitle')}
        options={REPORT_REASONS.map((r) => ({ id: r, label: t(`users.reasons.${r}`) }))}
        selected={[]}
        max={1}
        onChange={(s) => s[0] && void report(s[0] as ReportReason)}
        onClose={() => setReporting(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
  },
});
