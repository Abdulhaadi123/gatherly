import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { useMeetMessage } from './queries';

interface MessageSheetProps {
  visible: boolean;
  person: { id: string; displayName: string };
  /** Messages without matching left this month. */
  left: number;
  onClose: () => void;
  onSent: () => void;
}

/** Premium: write to someone before matching; their chat opens once it is sent. */
export function MessageSheet({ visible, person, left, onClose, onSent }: MessageSheetProps) {
  const { t } = useTranslation();
  const send = useMeetMessage();
  const [body, setBody] = useState('');

  const submit = () =>
    send.mutate(
      { targetId: person.id, body: body.trim() },
      {
        onSuccess: ({ conversationId }) => {
          onClose();
          setBody('');
          onSent();
          router.push(`/chats/${conversationId}`);
        },
      },
    );

  return (
    <BottomSheet
      visible={visible}
      title={t('meet.message.title', { name: person.displayName })}
      onClose={onClose}
    >
      <AppText color="textSecondary">{t('meet.message.left', { count: left })}</AppText>
      {send.isError ? <Notice tone="error" message={t(errorKey(send.error))} /> : null}
      <TextField
        label={t('meet.message.label')}
        hideLabel
        multiline
        maxLength={1000}
        value={body}
        onChangeText={setBody}
        placeholder={t('meet.message.placeholder')}
      />
      <Button
        label={t('meet.message.send')}
        disabled={!body.trim()}
        loading={send.isPending}
        onPress={submit}
      />
    </BottomSheet>
  );
}
