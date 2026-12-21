import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { usePayoutAccount, useSavePayoutAccount } from './queries';

/** Where a host is paid. Only the last four digits are ever shown back. */
export function PayoutAccount() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const current = usePayoutAccount().data?.account;
  const save = useSavePayoutAccount();
  const [method, setMethod] = useState<'BANK' | 'WALLET'>('BANK');
  const [accountTitle, setTitle] = useState('');
  const [accountNumber, setNumber] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function submit() {
    const number = accountNumber.replace(/[\s-]/g, '');
    if (accountTitle.trim().length < 2 || !/^[A-Za-z0-9]{6,34}$/.test(number))
      return setProblem('events.payoutAccount.invalid');
    setProblem(null);
    save.mutate(
      { method, accountTitle: accountTitle.trim(), accountNumber: number },
      { onSuccess: () => router.back(), onError: (e) => setProblem(errorKey(e)) },
    );
  }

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
        <View style={styles.row}>
          {(['BANK', 'WALLET'] as const).map((key) => (
            <Chip
              key={key}
              label={t(`events.payoutAccount.method.${key}`)}
              selected={method === key}
              onPress={() => setMethod(key)}
            />
          ))}
        </View>
        <TextField
          label={t('events.payoutAccount.accountTitle')}
          value={accountTitle}
          onChangeText={setTitle}
          maxLength={80}
        />
        <TextField
          label={t('events.payoutAccount.number')}
          value={accountNumber}
          onChangeText={setNumber}
          autoCapitalize="characters"
          maxLength={40}
        />
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        <Button label={t('common.save')} loading={save.isPending} onPress={submit} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14 },
  row: { flexDirection: 'row', gap: 8 },
});
