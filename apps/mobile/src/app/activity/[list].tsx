import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useLikedPosts } from '@/features/activity/queries';
import { PlanCard } from '@/features/plans/PlanCard';
import { useJoinedPlans } from '@/features/plans/queries';
import { PostCard } from '@/features/posts/PostCard';
import { useTheme } from '@/theme/theme';

/** Posts I liked, or plans I asked to join or am in. */
export default function ActivityListScreen() {
  const { list } = useLocalSearchParams<{ list: string }>();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const plans = list === 'plans';
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t(plans ? 'activity.tabs.plans' : 'activity.tabs.liked')} />
      {plans ? <Plans /> : <Liked />}
    </View>
  );
}

function Liked() {
  const { t } = useTranslation();
  return (
    <PagedList
      query={useLikedPosts()}
      keyOf={(post) => post.id}
      render={(post) => <PostCard post={post} />}
      emptyText={t('activity.empty.liked')}
    />
  );
}

function Plans() {
  const { t } = useTranslation();
  return (
    <PagedList
      query={useJoinedPlans()}
      keyOf={(plan) => plan.id}
      render={(plan) => <PlanCard plan={plan} />}
      emptyText={t('activity.empty.plans')}
    />
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
