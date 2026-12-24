import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { useSavePayoutAccount } from './queries';

/** The fields for a payout account and their save button, on the account screen or inside a form. */
export function PayoutForm({ onSaved }: { onSaved?: () => void }) {
  const { t } = useTranslation();
  const save = useSavePayoutAccount();
  const [provider, setProvider] = useState('');
  const [accountTitle, setTitle] = useState('');
  const [accountNumber, setNumber] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const filled = [provider, accountTitle, accountNumber].every((text) => text.trim().length >= 2);

  function submit() {
    const number = accountNumber.replace(/[\s-]/g, '');
    if (!/^[A-Za-z0-9]{6,34}$/.test(number)) return setProblem('events.payoutAccount.invalid');
    setProblem(null);
    save.mutate(
      { provider: provider.trim(), accountTitle: accountTitle.trim(), accountNumber: number },
      { onSuccess: onSaved, onError: (e) => setProblem(errorKey(e)) },
    );
  }

  return (
    <View style={styles.form}>
      <TextField
        label={t('events.payoutAccount.provider')}
        placeholder={t('events.payoutAccount.providerExample')}
        value={provider}
        onChangeText={setProvider}
        maxLength={60}
      />
      <TextField
        label={t('events.payoutAccount.accountTitle')}
        placeholder={t('events.payoutAccount.accountTitleExample')}
        value={accountTitle}
        onChangeText={setTitle}
        maxLength={80}
      />
      <TextField
        label={t('events.payoutAccount.number')}
        placeholder="PK00BANK0000000000000000"
        hint={t('events.payoutAccount.privacy')}
        value={accountNumber}
        onChangeText={setNumber}
        autoCapitalize="characters"
        maxLength={40}
      />
      {problem ? <Notice tone="error" message={t(problem)} /> : null}
      <Button
        variant="secondary"
        label={t('events.payoutAccount.save')}
        disabled={!filled}
        loading={save.isPending}
        onPress={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
});
