import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { sayError } from '@/lib/say';
import { ChatThemeSheet } from './ChatThemeSheet';
import { MUTE_HOURS } from './logic';
import { type ChatDetail, useMute } from './queries';

interface ChatOptionsProps {
  chat: ChatDetail;
  onSearch: () => void;
  onClose: () => void;
}

/** What "…" on a chat offers: for two people a card, for more a list from the bottom. */
export function ChatOptions({ chat, onSearch, onClose }: ChatOptionsProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<'menu' | 'theme' | 'topic' | 'alerts'>('menu');

  function search() {
    onClose();
    onSearch();
  }
  function go(href: string) {
    onClose();
    router.push(href as Href);
  }

  if (step === 'theme') return <ChatThemeSheet onClose={onClose} />;
  if (step === 'topic') return <TopicNote onClose={onClose} />;
  if (step === 'alerts') return <LoungeAlerts chat={chat} onClose={onClose} />;
  if (chat.kind === 'direct')
    return (
      <Dialog title={chat.title} onClose={onClose}>
        <Button
          variant="outlined"
          label={t('chat.suggestPlan')}
          onPress={() => go(`/plans/new?friends=1&with=${chat.refId}`)}
        />
        <Button variant="outlined" label={t('chat.find.chat')} onPress={search} />
        <Button variant="outlined" label={t('chat.theme.title')} onPress={() => setStep('theme')} />
      </Dialog>
    );

  const lounge = chat.kind === 'circle';
  return (
    <ActionSheet
      plain
      title={chat.title}
      onClose={onClose}
      actions={[
        { icon: 'search-outline', label: t('chat.find.action'), onPress: search },
        {
          icon: 'people-outline',
          label: t('chat.viewMembers'),
          onPress: () =>
            go(lounge ? `/circles/${chat.refId}/members` : `/chats/${chat.conversationId}/info`),
        },
        lounge && {
          icon: 'information-circle-outline',
          label: t('chat.topic.title'),
          onPress: () => setStep('topic'),
        },
        lounge && {
          icon: 'notifications-outline',
          label: t('chat.alerts.action'),
          onPress: () => setStep('alerts'),
        },
        !lounge && {
          icon: 'color-palette-outline',
          label: t('chat.theme.title'),
          onPress: () => setStep('theme'),
        },
      ]}
    />
  );
}

/** Said once more to whoever asks: what a chat with the whole city is for. */
export function TopicNote({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog title={t('chat.topic.title')} body={t('chat.topic.body')} onClose={onClose}>
      <Button variant="outlined" label={t('common.ok')} onPress={onClose} />
    </Dialog>
  );
}

/** A Lounge is quiet until somebody wants to hear it. */
function LoungeAlerts({ chat, onClose }: { chat: ChatDetail; onClose: () => void }) {
  const { t } = useTranslation();
  const mute = useMute(chat.conversationId);
  // Open until the answer is there: a closed dialog could not say that something went wrong.
  const done = { onError: sayError, onSettled: onClose };
  return (
    <Dialog title={t('chat.alerts.title')} body={t('chat.alerts.body')} onClose={onClose}>
      <Button variant="secondary" label={t('common.cancel')} onPress={onClose} />
      {chat.alerts ? null : (
        <Button
          variant="outlined"
          label={t('chat.alerts.on')}
          loading={mute.isPending && mute.variables === null}
          onPress={() => mute.mutate(null, done)}
        />
      )}
      {chat.muted ? null : (
        <Button
          variant="outlined"
          label={t('chat.mute')}
          loading={mute.isPending && mute.variables !== null}
          onPress={() => mute.mutate(Math.max(...MUTE_HOURS), done)}
        />
      )}
    </Dialog>
  );
}
