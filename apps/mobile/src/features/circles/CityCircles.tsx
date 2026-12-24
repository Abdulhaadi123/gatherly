import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { PICTURE_WINDOW, flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import {
  CATEGORY_ICON,
  CIRCLE_CATEGORIES,
  type CircleCategory,
  categoryLabelKey,
} from './categories';
import { CircleOptions } from './CircleOptions';
import { CircleTile } from './components';
import { useDiscoverCircles, useMyCircles } from './queries';

/** Of my own circles; the rest are a tap away. */
const MINE_SHOWN = 3;

/** Discover, Circles: by category, my own circles, and the ones to join. */
export function CityCircles() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<CircleCategory | undefined>();
  const [showOptions, setShowOptions] = useState(false);
  const circles = useDiscoverCircles({ category });
  const mine = useMyCircles();
  const joined = flattenPages(mine.data).filter((c) => !category || c.category === category);
  const inset = { paddingHorizontal: layout.screenPadding };

  const head = (
    <View style={styles.head}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.chips, inset]}
      >
        {[undefined, ...CIRCLE_CATEGORIES].map((key) => (
          <Chip
            key={key ?? 'all'}
            tile
            icon={key ? CATEGORY_ICON[key] : 'grid-outline'}
            label={t(key ? categoryLabelKey(key) : 'circles.allCategories')}
            selected={category === key}
            onPress={() => setCategory(key)}
          />
        ))}
      </ScrollView>

      {joined.length > 0 ? (
        <View style={[styles.section, inset]}>
          <AppText variant="heading" accessibilityRole="header">
            {t('circles.yourCircles')}
          </AppText>
          {joined.slice(0, MINE_SHOWN).map((circle) => (
            <CircleTile key={circle.id} circle={circle} />
          ))}
          {joined.length > MINE_SHOWN ? (
            <Button
              variant="secondary"
              label={t('events.seeAll')}
              onPress={() => router.push('/circles/mine' as Href)}
            />
          ) : null}
        </View>
      ) : null}

      <View style={[styles.title, inset]}>
        <AppText variant="heading" accessibilityRole="header" style={styles.flex}>
          {t('circles.suggested')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('circles.options')}
          accessibilityState={{ expanded: showOptions }}
          onPress={() => setShowOptions((on) => !on)}
          hitSlop={12}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={showOptions ? colors.primary : colors.text}
          />
        </Pressable>
      </View>
      {showOptions ? <CircleOptions /> : null}
    </View>
  );

  return (
    <FlatList
      windowSize={PICTURE_WINDOW}
      data={flattenPages(circles.data)}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={head}
      contentContainerStyle={{
        gap: 18,
        paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={circles.isRefetching && !circles.isFetchingNextPage}
          onRefresh={() => {
            void circles.refetch();
            void mine.refetch();
          }}
          tintColor={colors.primary}
        />
      }
      onEndReached={() =>
        circles.hasNextPage && !circles.isFetchingNextPage && void circles.fetchNextPage()
      }
      onEndReachedThreshold={0.5}
      renderItem={({ item }) => (
        <View style={inset}>
          <CircleTile circle={item} />
        </View>
      )}
      ListFooterComponent={
        circles.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
        ) : undefined
      }
      ListEmptyComponent={
        circles.isPending ? (
          <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
        ) : circles.isError ? (
          <View style={styles.empty}>
            <AppText color="textSecondary" align="center">
              {t('errors.network')}
            </AppText>
            <Button label={t('common.retry')} onPress={() => void circles.refetch()} />
          </View>
        ) : (
          <View style={styles.empty}>
            <AppText variant="heading" align="center">
              {t('circles.emptyTitle')}
            </AppText>
            <AppText color="textSecondary" align="center">
              {t('circles.emptyBody')}
            </AppText>
            <Button label={t('circles.startOne')} onPress={() => router.push('/circles/new')} />
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { gap: 26, paddingTop: 6 },
  chips: { gap: 10 },
  section: { gap: 14 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 24, paddingHorizontal: 24 },
});
