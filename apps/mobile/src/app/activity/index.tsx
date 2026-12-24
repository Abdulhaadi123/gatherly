import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ActivityCard } from '@/features/activity/ActivityCard';
import { ActivityStats } from '@/features/activity/ActivityStats';
import { useActivity } from '@/features/activity/queries';
import { useOpenChat } from '@/features/chat/queries';
import { useMyCircles } from '@/features/circles/queries';
import { useTheme } from '@/theme/theme';

/** What I did, for my eyes only: how much, with whom, and in which circles. */
export default function ActivityScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('activity.title')}
        right={
          <View style={[styles.private, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="lock-closed" size={14} color={colors.primary} />
            <AppText variant="caption" color="primary">
              {t('activity.private')}
            </AppText>
          </View>
        }
      />
      <PagedList
        query={useMyCircles()}
        keyOf={(circle) => circle.id}
        header={<Above />}
        render={(circle) => (
          <ActivityCard
            picture={circle.coverUrl}
            name={circle.name}
            under={t(`activity.role.${circle.myStatus}`)}
            onPress={() => router.push(`/circles/${circle.id}` as Href)}
          />
        )}
        emptyText={t('activity.empty.circles')}
      />
    </View>
  );
}

/** Everything over my circles, which are the list. */
function Above() {
  const { t } = useTranslation();
  const { data } = useActivity();
  const chat = useOpenChat();
  const closest = data?.closest;
  return (
    <View style={styles.above}>
      <ActivityStats />
      {closest ? (
        <>
          <AppText variant="title">{t('activity.people')}</AppText>
          <ActivityCard
            person
            picture={closest.user.photoUrl}
            over={t('activity.closest')}
            name={closest.user.displayName}
            under={t('activity.messages', { count: closest.messages })}
            disabled={chat.isPending}
            onPress={() => chat.mutate({ kind: 'direct', refId: closest.user.id })}
          />
        </>
      ) : null}
      <RowGroup borderless tinted>
        <ListRow
          icon="heart-outline"
          title={t('activity.tabs.liked')}
          onPress={() => router.push('/activity/liked' as Href)}
        />
        <ListRow
          icon="paper-plane-outline"
          title={t('activity.tabs.plans')}
          onPress={() => router.push('/activity/plans' as Href)}
          last
        />
      </RowGroup>
      <AppText variant="title">{t('activity.tabs.circles')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  private: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  above: { gap: 16 },
});
