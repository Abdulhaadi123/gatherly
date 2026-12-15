import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { deleteAccount } from '@/features/auth/queries';

/** Permanent. Asks for the password and confirms twice, because there is no undo. */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function confirm() {
    setError(null);
    Alert.alert(t('settings.deleteConfirmTitle'), t('settings.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteForever'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await deleteAccount(password, queryClient);
          } catch (e) {
            setError(errorKey(e));
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <FormScreen
      title={t('settings.deleteAccount')}
      footer={
        <Button
          label={t('settings.deleteForever')}
          onPress={confirm}
          loading={busy}
          disabled={password.length === 0}
        />
      }
    >
      <AppText variant="body">{t('settings.deleteBody')}</AppText>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="current-password"
      />
    </FormScreen>
  );
}
