import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { GamesSheet } from '@/features/games/GamesSheet';
import { fetchCurrentGame } from '@/features/games/queries';
import { sayError } from '@/lib/say';
import { MUTE_HOURS } from './logic';
import { type ChatRow, useClearChat, useMute } from './queries';

interface ChatMenuProps {
  chat: ChatRow;
  chatId: string;
  onClose: () => void;
}

/** What a held chat offers: its games, silence, and deleting it for myself. Mount it while open. */
export function ChatMenu({ chat, chatId, onClose }: ChatMenuProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<'menu' | 'games' | 'delete'>('menu');
  const [looking, setLooking] = useState(false);
  const mute = useMute(chatId);
  const clear = useClearChat(chatId);
  // Open until the answer is there: a closed menu could not say that something went wrong.
  const done = { onError: sayError, onSettled: onClose };

  /** Straight to the game that is going on; the list of games when there is none. */
  async function games() {
    setLooking(true);
    try {
      const { gameId } = await fetchCurrentGame(chatId);
      if (!gameId) return setStep('games');
      onClose();
      router.push(`/games/${gameId}` as Href);
    } catch (e) {
      sayError(e);
    } finally {
      setLooking(false);
    }
  }

  if (step === 'games')
    return (
      <GamesSheet
        chatId={chatId}
        direct={chat.kind === 'direct'}
        onClose={onClose}
        onSent={() => router.push(`/chats/${chatId}` as Href)}
      />
    );
  if (step === 'delete')
    return (
      <ConfirmDialog
        title={t('chat.menu.deleteTitle')}
        body={t('chat.menu.deleteBody')}
        action={t('chat.menu.deleteAction')}
        onCancel={onClose}
        onConfirm={() => clear.mutate(undefined, done)}
      />
    );
  return (
    <Dialog title={chat.title} body={t('chat.menu.body')} onClose={onClose}>
      <Button variant="secondary" label={t('common.cancel')} onPress={onClose} />
      <Button
        variant="outlined"
        label={t('chat.menu.games')}
        loading={looking}
        onPress={() => void games()}
      />
      <Button
        variant="outlined"
        label={t(chat.muted ? 'chat.menu.unmute' : 'chat.menu.mute')}
        loading={mute.isPending}
        onPress={() => mute.mutate(chat.muted ? null : Math.max(...MUTE_HOURS), done)}
      />
      <Button
        variant="dangerSoft"
        label={t('chat.menu.delete')}
        onPress={() => setStep('delete')}
      />
    </Dialog>
  );
}
