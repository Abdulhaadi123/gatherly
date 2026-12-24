import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { submitAppeal } from './queries';

interface AppealSheetProps {
  email: string;
  password: string;
  onClose: () => void;
}

/** Offered when signing in is refused: ask for the suspension or ban to be looked at again. */
export function AppealSheet({ email, password, onClose }: AppealSheetProps) {
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function send() {
    if (message.trim().length < 10) return setError('appeal.tooShort');
    setError(null);
    setBusy(true);
    try {
      await submitAppeal({ email, password, message: message.trim() });
      setSent(true);
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible title={t('appeal.title')} onClose={onClose}>
      {sent ? (
        <Notice tone="success" message={t('appeal.sent')} />
      ) : (
        <>
          <AppText color="textSecondary">{t('appeal.body')}</AppText>
          <TextField
            label={t('appeal.message')}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={1000}
          />
          {error ? <Notice tone="error" message={t(error)} /> : null}
          <Button label={t('appeal.send')} loading={busy} onPress={() => void send()} />
        </>
      )}
    </BottomSheet>
  );
}
