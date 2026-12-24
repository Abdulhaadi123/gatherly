import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useTheme } from '@/theme/theme';
import { PayoutForm } from './PayoutForm';
import { usePayoutAccount } from './queries';

/** Where a host is paid. Only the last four digits are ever shown back. */
export function PayoutAccount() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const current = usePayoutAccount().data?.account;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('events.payoutAccount.title')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Notice message={t('events.payoutAccount.intro')} />
        {current ? (
          <Notice
            message={t('events.payoutAccount.current', {
              title: current.accountTitle,
              last4: current.last4,
            })}
          />
        ) : null}
        <PayoutForm onSaved={() => router.back()} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14 },
});
