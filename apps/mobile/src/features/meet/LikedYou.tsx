import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { PersonRow } from '@/features/friends/components';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { MatchModal, type NewMatch } from './MatchModal';
import { useLikedYou, useSwipe } from './queries';
import { Smudges } from './Smudges';

/** "Who liked you": the likes waiting for an answer. */
export function LikedYou() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const liked = useLikedYou();
  const swipe = useSwipe();
  const [match, setMatch] = useState<NewMatch | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const first = liked.data?.pages[0];
  const people = flattenPages(liked.data);

  function answer(
    user: { id: string; displayName: string; photoUrl: string | null },
    direction: 'like' | 'pass',
  ) {
    setProblem(null);
    swipe.mutate(
      { targetId: user.id, direction },
      {
        onSuccess: (result) => {
          if (result.matched && result.conversationId)
            setMatch({
              name: user.displayName,
              photo: user.photoUrl,
              conversationId: result.conversationId,
            });
        },
        onError: (error) => setProblem(errorKey(error)),
      },
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <AppText variant="title" accessibilityRole="header">
        {t('meet.liked.title')}
      </AppText>
      {problem ? <Notice tone="error" message={t(problem)} /> : null}
      {liked.isError ? <Notice tone="error" message={t(errorKey(liked.error))} /> : null}
      {liked.isPending ? <ActivityIndicator color={colors.primary} /> : null}

      {first && (first.locked || first.count === 0) ? (
        <Card elevated style={styles.locked}>
          {first.count > 0 ? <Smudges count={first.count} size={72} /> : null}
          <AppText variant="title" align="center">
            {first.count > 0 ? t('meet.liked.count', { count: first.count }) : t('meet.liked.none')}
          </AppText>
          {first.locked && first.count > 0 ? (
            <>
              <AppText color="textSecondary" align="center">
                {t('meet.liked.lockedBody')}
              </AppText>
              <Button label={t('meet.liked.unlock')} onPress={() => router.push('/meet/plus')} />
              <AppText variant="caption" color="textSecondary" align="center">
                {t('meet.liked.free')}
              </AppText>
            </>
          ) : null}
        </Card>
      ) : null}

      {people.map(({ user }) => (
        <PersonRow key={user.id} user={user}>
          <Button
            compact
            variant="secondary"
            label={t('meet.card.pass')}
            onPress={() => answer(user, 'pass')}
          />
          <Button compact label={t('meet.card.connect')} onPress={() => answer(user, 'like')} />
        </PersonRow>
      ))}
      {liked.hasNextPage ? (
        <Button
          variant="secondary"
          label={t('circles.showMorePeople')}
          loading={liked.isFetchingNextPage}
          onPress={() => void liked.fetchNextPage()}
        />
      ) : null}

      <MatchModal match={match} onClose={() => setMatch(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingTop: 14 },
  locked: { alignItems: 'stretch', gap: 12, paddingVertical: 24 },
});
