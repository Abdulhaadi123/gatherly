import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PlanCard } from '@/features/plans/PlanCard';
import { PostCard } from '@/features/posts/PostCard';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

type Tab = 'plans' | 'circlePosts' | 'feedPosts';
const TABS: Tab[] = ['plans', 'circlePosts', 'feedPosts'];

// The keys start with 'posts','feed' and 'plans' so likes, deletes and cancels refresh these lists too.
const useMyPosts = (where: 'feed' | 'circle') =>
  useInfiniteQuery(
    pagedQuery(['posts', 'feed', 'mine', where], (cursor) =>
      request(() =>
        api.GET('/v1/posts/mine', { params: { query: { in: where, cursor, limit: 20 } } }),
      ),
    ),
  );
const useMyPlans = () =>
  useInfiniteQuery(
    pagedQuery(['plans', 'list', 'mine'], (cursor) =>
      request(() => api.GET('/v1/plans/mine', { params: { query: { cursor, limit: 20 } } })),
    ),
  );

const HUB = [
  { key: 'plans', icon: 'paper-plane-outline' },
  { key: 'events', icon: 'calendar-outline' },
  { key: 'circlePosts', icon: 'chatbubbles-outline' },
  { key: 'feedPosts', icon: 'newspaper-outline' },
] as const;

/** The kinds of things a person makes, each opening its own list. Events arrive with Phase 3. */
function ContentHub() {
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const surface = { backgroundColor: colors.surface, borderRadius: radius.lg };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('myContent.title')} />
      <ScrollView
        contentContainerStyle={{
          gap: 12,
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <View style={[styles.intro, surface, shadow.card]}>
          <AppText variant="title">{t('myContent.introTitle')}</AppText>
          <AppText color="textSecondary">{t('myContent.introBody')}</AppText>
        </View>
        {HUB.map(({ key, icon }) => {
          const soon = key === 'events';
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ disabled: soon }}
              disabled={soon}
              onPress={() => router.push(`/my-content?tab=${key}` as Href)}
              style={[styles.kind, surface, shadow.card, { opacity: soon ? 0.55 : 1 }]}
            >
              <View style={[styles.kindIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name={icon} size={22} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="heading">{t(`myContent.tabs.${key}`)}</AppText>
                <AppText color="textSecondary">{t(`myContent.about.${key}`)}</AppText>
                <AppText variant="label" color="primary">
                  {soon ? t('createMenu.soon') : t('myContent.manage')}
                </AppText>
              </View>
              <Ionicons
                name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** What the person made: their plans and their posts (anonymous ones too), to open or remove. */
export default function MyContentScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const tab = TABS.find((key) => key === asked);
  const plans = useMyPlans();
  const circlePosts = useMyPosts('circle');
  const feedPosts = useMyPosts('feed');

  if (!tab) return <ContentHub />;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t(`myContent.tabs.${tab}`)} />
      {tab === 'plans' ? (
        <PagedList
          query={plans}
          keyOf={(plan) => plan.id}
          render={(plan) => <PlanCard plan={plan} />}
          emptyText={t('myContent.empty.plans')}
        />
      ) : (
        <PagedList
          key={tab}
          query={tab === 'circlePosts' ? circlePosts : feedPosts}
          keyOf={(post) => post.id}
          render={(post) => <PostCard post={post} />}
          emptyText={t(`myContent.empty.${tab}`)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, gap: 4 },
  intro: { padding: 20, gap: 6 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  kindIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
