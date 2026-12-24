import { ApiError } from '@gatherly/api-client';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  type FlatListInstance,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { errorKey } from '@/features/auth/errors';
import { PICTURE_WINDOW, flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { CircleNote } from './CircleNote';
import { PostCard } from './PostCard';
import { type Sort, useFeed } from './queries';

interface CirclePostsProps {
  circleId: string;
  /** The rest of the circle's page above the posts. */
  header: ReactElement;
  /** Room under the last post, for the round button over the list. */
  bottom: number;
  /** The person asked to write something. */
  writing: boolean;
  onWritten: () => void;
  /** Offers to make a plan here while there are no posts. */
  onPlan?: () => void;
}

/** A circle's page on its Posts tab: write (members), sort, read. The page is the list itself. */
export function CirclePosts({
  circleId,
  header,
  bottom,
  writing,
  onWritten,
  onPlan,
}: CirclePostsProps) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const [sort, setSort] = useState<Sort>('recommended');
  const feed = useFeed({ circleId, sort });
  const list = useRef<FlatListInstance>(null);

  // What is being written appears above the posts, wherever the person was reading.
  useEffect(() => {
    if (writing) list.current?.scrollToOffset({ offset: 0 });
  }, [writing]);

  const membersOnly = feed.error instanceof ApiError && feed.error.code === 'members_only';

  const top = (
    <View style={styles.top}>
      {header}
      {writing ? <CircleNote circleId={circleId} onClose={onWritten} /> : null}
      {membersOnly ? null : (
        <View
          style={[
            styles.sorts,
            {
              borderColor: colors.border,
              borderRadius: radius.pill,
              backgroundColor: colors.surface,
            },
          ]}
        >
          {(['recommended', 'latest'] as const).map((key) => (
            <Chip
              key={key}
              soft
              label={t(`posts.sort.${key}`)}
              selected={sort === key}
              onPress={() => setSort(key)}
            />
          ))}
        </View>
      )}
    </View>
  );

  const instead = () => {
    if (feed.isPending) return <ActivityIndicator color={colors.primary} style={styles.spinner} />;
    if (membersOnly)
      return (
        <View style={styles.message}>
          <Ionicons name="lock-closed-outline" size={32} color={colors.textSecondary} />
          <AppText color="textSecondary" align="center">
            {t('errors.members_only')}
          </AppText>
        </View>
      );
    if (feed.isError)
      return (
        <View style={styles.message}>
          <AppText color="textSecondary" align="center">
            {t(errorKey(feed.error))}
          </AppText>
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => void feed.refetch()}
          />
        </View>
      );
    return (
      <View style={styles.message}>
        <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="chatbubbles-outline" size={30} color={colors.primary} />
        </View>
        <AppText variant="heading" align="center">
          {t('posts.emptyCircleTitle')}
        </AppText>
        <AppText color="textSecondary" align="center">
          {t('posts.emptyCircle')}
        </AppText>
        {onPlan ? <Button label={t('circles.planHere')} onPress={onPlan} /> : null}
      </View>
    );
  };

  return (
    <FlatList
      windowSize={PICTURE_WINDOW}
      ref={list}
      data={flattenPages(feed.data)}
      keyExtractor={(post) => post.id}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        gap: 12,
        paddingHorizontal: layout.screenPadding,
        paddingBottom: bottom,
      }}
      refreshControl={
        <RefreshControl
          refreshing={feed.isRefetching && !feed.isFetchingNextPage}
          onRefresh={() => void feed.refetch()}
          tintColor={colors.primary}
        />
      }
      onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && void feed.fetchNextPage()}
      onEndReachedThreshold={0.5}
      renderItem={({ item }) => <PostCard post={item} inCircle />}
      ListHeaderComponent={top}
      ListEmptyComponent={instead()}
      ListFooterComponent={
        feed.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  top: { gap: 14 },
  sorts: { flexDirection: 'row', alignSelf: 'flex-start', gap: 4, padding: 4, borderWidth: 1 },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: { margin: 24 },
  message: { alignItems: 'center', gap: 12, paddingTop: 28, paddingHorizontal: 12 },
});
