import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { Empty } from './Empty';
import { stillWaiting } from './logic';
import { type MeetAnswer, MeetCardSwipe } from './MeetCardSwipe';
import { MatchModal, type NewMatch } from './MatchModal';
import { MessageSheet } from './MessageSheet';
import { type MeetPerson, useMeetDeck, useMeetStatus, useSwipe } from './queries';
import { SafetyLink } from './SafetyLink';

/** The people to decide about, one at a time. */
export function ForYou() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const deck = useMeetDeck();
  const swipe = useSwipe();
  const status = useMeetStatus().data;
  const [writing, setWriting] = useState(false);
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());
  const [height, setHeight] = useState(0);
  const [match, setMatch] = useState<NewMatch | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const waiting = stillWaiting(deck.data?.items ?? [], answered);
  const top = waiting[0];

  // Blocked or written to: swipes clear the cached deck themselves.
  const drop = (id: string) => {
    setAnswered((now) => new Set(now).add(id));
    // The last one of this batch: ask for more.
    if (waiting.length <= 1) void deck.refetch();
  };

  const restore = (id: string) =>
    setAnswered((now) => new Set([...now].filter((other) => other !== id)));

  function answer(person: MeetPerson, direction: MeetAnswer) {
    setProblem(null);
    setAnswered((now) => new Set(now).add(person.id));
    swipe.mutate(
      { targetId: person.id, direction },
      {
        onSuccess: (result) => {
          if (result.matched && result.conversationId)
            setMatch({
              name: person.displayName,
              photo: person.photos[0] ?? null,
              conversationId: result.conversationId,
            });
        },
        // The card comes back: nothing was recorded.
        onError: (error) => {
          restore(person.id);
          setProblem(errorKey(error));
        },
      },
    );
  }

  return (
    <View style={styles.fill}>
      {problem === 'errors.likes_used_up' ? (
        <View style={styles.limit}>
          <Notice message={`${t('meet.limit.title')}. ${t('meet.limit.body')}`} />
          <Button
            compact
            variant="tonal"
            label={t('meet.limit.action')}
            onPress={() => router.push('/meet/plans')}
          />
        </View>
      ) : problem ? (
        <View style={styles.limit}>
          <Notice tone="error" message={t(problem)} />
        </View>
      ) : null}

      <View style={styles.cardSlot} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {deck.isPending ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : deck.isError ? (
          <Empty
            icon="cloud-offline-outline"
            title={t(errorKey(deck.error))}
            action={t('common.retry')}
            onAction={() => void deck.refetch()}
          />
        ) : top && height > 0 ? (
          <MeetCardSwipe
            key={top.id}
            person={top}
            height={height}
            onAnswer={(direction) => answer(top, direction)}
            footer={
              <>
                {top.takesMessages ? (
                  <Button
                    variant="secondary"
                    icon="chatbubble-outline"
                    label={t('meet.message.button')}
                    // Writing before a match is Premium: everyone else is shown what that is.
                    onPress={() =>
                      status?.plus?.plan === 'premium'
                        ? setWriting(true)
                        : router.push('/meet/premium')
                    }
                  />
                ) : null}
                <SafetyLink id={top.id} name={top.displayName} onGone={() => drop(top.id)} />
              </>
            }
          />
        ) : !top ? (
          <ScrollView contentContainerStyle={styles.grow}>
            <Empty
              icon="people-outline"
              title={t('meet.empty.title')}
              body={t('meet.empty.body')}
              action={t('common.retry')}
              onAction={() => void deck.refetch()}
            />
          </ScrollView>
        ) : null}
      </View>

      {top ? (
        <MessageSheet
          key={top.id}
          visible={writing}
          person={top}
          left={status?.messagesLeft ?? 0}
          onClose={() => setWriting(false)}
          onSent={() => drop(top.id)}
        />
      ) : null}
      <MatchModal match={match} onClose={() => setMatch(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cardSlot: { flex: 1, marginHorizontal: 2 },
  grow: { flexGrow: 1 },
  limit: { gap: 8, paddingBottom: 8, paddingHorizontal: 16 },
  spinner: { marginTop: 48 },
});
