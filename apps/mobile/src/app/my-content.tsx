import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { MyPlanCard } from '@/features/plans/MyPlanCard';
import { useMyPlans } from '@/features/plans/queries';
import { useMyPosts } from '@/features/posts/queries';
import { MyPostCard } from '@/features/posts/MyPostCard';
import { useTheme } from '@/theme/theme';

type Tab = 'plans' | 'circlePosts' | 'feedPosts';
const TABS: Tab[] = ['plans', 'circlePosts', 'feedPosts'];

const HUB = [
  { key: 'plans', icon: 'paper-plane-outline' },
  { key: 'events', icon: 'calendar-outline' },
  { key: 'circlePosts', icon: 'chatbubbles-outline' },
  { key: 'feedPosts', icon: 'newspaper-outline' },
] as const;

/** The kinds of things a person makes, each opening its own list. */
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
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              onPress={() =>
                router.push(
                  (key === 'events' ? '/tickets?tab=hosting' : `/my-content?tab=${key}`) as Href,
                )
              }
              style={[styles.kind, surface, shadow.card]}
            >
              <View style={[styles.kindIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name={icon} size={22} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="heading">{t(`myContent.tabs.${key}`)}</AppText>
                <AppText color="textSecondary">{t(`myContent.about.${key}`)}</AppText>
                <AppText variant="label" color="primary">
                  {t('myContent.manage')}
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
  const plans = useMyPlans(tab === 'plans');
  const posts = useMyPosts(
    tab === 'circlePosts' ? 'circle' : 'feed',
    tab !== undefined && tab !== 'plans',
  );

  if (!tab) return <ContentHub />;

  const list = {
    header: (
      <AppText color="textSecondary" style={styles.lead}>
        {t(`myContent.lead.${tab}`)}
      </AppText>
    ),
    emptyIcon: HUB.find(({ key }) => key === tab)?.icon,
    emptyTitle: t(`myContent.empty.${tab}`),
    emptyText: t(`myContent.emptyBody.${tab}`),
  };
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t(`myContent.titles.${tab}`)} />
      {tab === 'plans' ? (
        <PagedList
          {...list}
          query={plans}
          keyOf={(plan) => plan.id}
          render={(plan) => <MyPlanCard plan={plan} />}
          emptyAction={{
            label: t('plans.empty.action'),
            onPress: () => router.push('/plans/new' as Href),
          }}
        />
      ) : (
        <PagedList
          {...list}
          key={tab}
          query={posts}
          keyOf={(post) => post.id}
          render={(post) => <MyPostCard post={post} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, gap: 4 },
  lead: { paddingBottom: 8 },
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
