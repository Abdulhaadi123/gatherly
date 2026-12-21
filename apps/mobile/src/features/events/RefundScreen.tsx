import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { useAskRefund } from './queries';

/** Why, and where to send the money back. */
export function RefundScreen({ eventId }: { eventId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const ask = useAskRefund(eventId);
  const [reason, setReason] = useState('');
  const [accountDetails, setAccount] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function submit() {
    if (reason.trim().length < 5 || accountDetails.trim().length < 5)
      return setProblem('events.refund.required');
    setProblem(null);
    ask.mutate(
      { reason: reason.trim(), accountDetails: accountDetails.trim() },
      {
        onSuccess: () => {
          Alert.alert(t('events.refund.sentTitle'), t('events.refund.sentBody'));
          router.back();
        },
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('events.askRefund')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <AppText color="textSecondary">{t('events.refund.intro')}</AppText>
        <TextField
          label={t('events.refund.reason')}
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={500}
        />
        <TextField
          label={t('events.refund.account')}
          value={accountDetails}
          onChangeText={setAccount}
          maxLength={200}
          hint={t('events.refund.accountHint')}
        />
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        <Button label={t('events.refund.send')} loading={ask.isPending} onPress={submit} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14 },
});
