import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  I18nManager,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { flattenPages } from '@/lib/paging';
import { useSettled } from '@/lib/use-settled';
import { useTheme } from '@/theme/theme';
import { EventCard, useEventTime } from './EventCard';
import { EventPoster } from './EventPoster';
import { ScheduleHead, ScheduleRow } from './EventSchedule';
import { byMonth, CATEGORY_ICON, dayShades, EVENT_CATEGORIES, type EventCategory } from './logic';
import { type EventCard as Listed, useEvents, useTopHosts } from './queries';

/** `feed` is the front page of the tab; the others are what its links lead to. */
type Mode = 'feed' | 'going' | 'past' | 'schedule' | EventCategory;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const GAP = 12;
const MIN_QUERY = 2;

interface Props {
  /** The filter button in the header is on: a search box narrows what is shown. */
  searching: boolean;
  onCloseSearch: () => void;
}

/** The Events tab of Discover: hosts, what is coming up, the kinds of events and the schedule. */
export function CityEvents({ searching, onCloseSearch }: Props) {
  const { colors, layout } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('feed');
  const [text, setText] = useState('');
  const settled = useSettled(text.trim());
  const q = searching && settled.length >= MIN_QUERY ? settled : undefined;

  const category = EVENT_CATEGORIES.find((key) => key === mode);
  const events = useEvents({
    when: mode === 'past' ? 'past' : 'upcoming',
    going: mode === 'going' || undefined,
    category,
    q,
  });
  const items = flattenPages(events.data);
  const pad = { paddingHorizontal: layout.screenPadding };
  const tile = Math.floor((width - layout.screenPadding * 2 - GAP) / 2);

  function closeSearch() {
    setText('');
    onCloseSearch();
  }

  const searchBox = searching ? (
    <View style={[styles.searchRow, pad]}>
      <View
        style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.primary }]}
      >
        <Ionicons name="search" size={18} color={colors.primary} />
        <TextInput
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder={t('events.searchPlaceholder')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('events.searchPlaceholder')}
          style={[styles.input, { color: colors.text }]}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={closeSearch}
        style={[styles.close, { backgroundColor: colors.surface }]}
      >
        <Ionicons name="close" size={22} color={colors.text} />
      </Pressable>
    </View>
  ) : null;

  const list = {
    contentContainerStyle: {
      paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
    },
    showsVerticalScrollIndicator: false,
    keyboardShouldPersistTaps: 'handled' as const,
    refreshControl: (
      <RefreshControl
        refreshing={events.isRefetching && !events.isFetchingNextPage}
        onRefresh={() => void events.refetch()}
        tintColor={colors.primary}
      />
    ),
    onEndReached: () =>
      events.hasNextPage && !events.isFetchingNextPage && void events.fetchNextPage(),
    onEndReachedThreshold: 0.5,
    ListFooterComponent: events.isFetchingNextPage ? (
      <ActivityIndicator color={colors.primary} style={styles.spinner} />
    ) : undefined,
  };

  const state = events.isPending ? (
    <ActivityIndicator color={colors.primary} style={styles.spinner} />
  ) : events.isError || items.length === 0 ? (
    <View style={[styles.empty, pad]}>
      <AppText color="textSecondary" align="center">
        {events.isError
          ? t(errorKey(events.error))
          : q
            ? t('events.empty.search')
            : t(`events.empty.${mode === 'past' || mode === 'going' ? mode : 'all'}`)}
      </AppText>
      {events.isError ? (
        <Button label={t('common.retry')} onPress={() => void events.refetch()} />
      ) : null}
    </View>
  ) : undefined;

  if (mode === 'schedule') {
    const shades = dayShades(items);
    return (
      <FlatList
        {...list}
        data={items}
        keyExtractor={(event) => event.id}
        ListHeaderComponent={
          <View style={styles.head}>
            {searchBox}
            <View style={[styles.scheduleTitle, pad]}>
              <View style={[styles.accent, { backgroundColor: colors.primary }]} />
              <AppText variant="bodyStrong" style={styles.flex}>
                {t('events.upcomingEvents')}
              </AppText>
              <Button
                compact
                icon="albums-outline"
                label={t('events.feed')}
                onPress={() => setMode('feed')}
              />
            </View>
            <View style={pad}>
              <ScheduleHead />
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={pad}>
            <ScheduleRow event={item} shade={shades[index]!} />
          </View>
        )}
        ListEmptyComponent={state}
        ListFooterComponent={
          <View style={[styles.links, pad]}>
            {events.isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : null}
            <Button
              compact
              variant="secondary"
              icon="people-outline"
              label={t('events.browseCircles')}
              onPress={() => router.setParams({ tab: 'circles' })}
            />
            <ShareWeek events={items} />
          </View>
        }
      />
    );
  }

  if (mode === 'past' || mode === 'going') {
    const months = byMonth(items, (iso) =>
      new Date(iso).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' }),
    );
    return (
      <FlatList
        {...list}
        data={months}
        keyExtractor={(group) => group.month}
        ListHeaderComponent={
          <View style={styles.head}>
            {searchBox}
            <View style={[styles.switchRow, pad]}>
              <View
                style={[
                  styles.segments,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {(['feed', 'going', 'past'] as const).map((key) => (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: mode === key }}
                    onPress={() => setMode(key)}
                    style={[
                      styles.segment,
                      mode === key && { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <AppText variant="bodyStrong">
                      {t(`events.view.${key === 'feed' ? 'all' : key}`)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <Button
                compact
                variant="secondary"
                icon="list-outline"
                label={t('events.scheduleAction')}
                onPress={() => setMode('schedule')}
              />
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.month, pad]}>
            <AppText variant="title">{item.month}</AppText>
            <View style={styles.grid}>
              {item.items.map((event) => (
                <EventPoster key={event.id} event={event} width={tile} />
              ))}
            </View>
          </View>
        )}
        ListEmptyComponent={
          mode === 'going' && events.isSuccess && !q ? (
            <NothingPlanned onDiscover={() => setMode('feed')} />
          ) : (
            state
          )
        }
      />
    );
  }

  if (category)
    return (
      <FlatList
        {...list}
        data={items}
        keyExtractor={(event) => event.id}
        ListHeaderComponent={
          <View style={styles.head}>
            {searchBox}
            <Pressable
              accessibilityRole="button"
              onPress={() => setMode('feed')}
              style={[styles.backRow, pad, { minHeight: layout.minTouchTarget }]}
            >
              <Ionicons
                name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
                size={20}
                color={colors.text}
              />
              <AppText variant="title">{t(`events.category.${category}`)}</AppText>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, pad]}>
            <EventCard event={item} />
          </View>
        )}
        ListEmptyComponent={state}
      />
    );

  // The feed: one screenful of sections, with the upcoming events running sideways.
  return (
    <ScrollView
      contentContainerStyle={list.contentContainerStyle}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={list.refreshControl}
    >
      <View style={styles.head}>
        {searchBox}
        {q ? null : <TopHosts />}

        <View style={[styles.sectionRow, pad]}>
          <AppText variant="title" style={styles.flex}>
            {t('events.home.upcoming')}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => setMode('past')} hitSlop={10}>
            <AppText variant="bodyStrong" color="primary">
              {t('events.viewPast')}
            </AppText>
          </Pressable>
        </View>
        {state ?? (
          <FlatList
            horizontal
            data={items}
            keyExtractor={(event) => event.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.row, pad]}
            renderItem={({ item }) => <EventPoster event={item} width={Math.round(width * 0.58)} />}
            onEndReached={list.onEndReached}
            onEndReachedThreshold={0.5}
          />
        )}

        <AppText variant="title" style={[pad, styles.gapTop]}>
          {t('events.browseCategory')}
        </AppText>
        <View style={[styles.categories, pad]}>
          {EVENT_CATEGORIES.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={t(`events.category.${key}`)}
              onPress={() => setMode(key)}
              style={styles.category}
            >
              <View
                style={[
                  styles.categoryIcon,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name={CATEGORY_ICON[key]} size={22} color={colors.text} />
              </View>
              <AppText variant="caption" align="center" numberOfLines={1}>
                {t(`events.category.${key}`)}
              </AppText>
            </Pressable>
          ))}
        </View>

        <View style={[styles.rule, { backgroundColor: colors.border }]} />
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('schedule')}
          style={[styles.schedule, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="calendar-outline" size={22} color={colors.textOnPrimary} />
          <AppText variant="heading" color="textOnPrimary">
            {t('events.scheduleAction')}
          </AppText>
        </Pressable>
      </View>
    </ScrollView>
  );
}

/** The three best-rated hosts of the city, each with their place. */
function TopHosts() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const hosts = useTopHosts().data?.items ?? [];
  if (hosts.length === 0) return null;
  const pad = { paddingHorizontal: layout.screenPadding };

  return (
    <View style={styles.head}>
      <AppText variant="title" style={pad}>
        {t('events.topHosts')}
      </AppText>
      <View style={[styles.hosts, pad]}>
        {hosts.slice(0, 3).map((host, index) => (
          <Pressable
            key={host.user.id}
            accessibilityRole="button"
            accessibilityLabel={host.user.displayName}
            onPress={() => router.push({ pathname: '/users/[id]', params: { id: host.user.id } })}
            style={[styles.host, { backgroundColor: colors.surface, borderRadius: radius.md }]}
          >
            <View style={[styles.rank, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="label" color="primary">{`#${index + 1}`}</AppText>
            </View>
            <Avatar uri={host.user.photoUrl} name={host.user.displayName} size={40} />
            <AppText variant="small" numberOfLines={1}>
              {host.user.displayName}
            </AppText>
            <AppText variant="small" color="textSecondary">
              {`${host.average.toFixed(1)} ★ (${host.count})`}
            </AppText>
          </Pressable>
        ))}
        {/* Empty places keep the cards one third wide when the city has fewer hosts. */}
        {Array.from({ length: Math.max(0, 3 - hosts.length) }, (_, i) => (
          <View key={i} style={styles.flex} />
        ))}
      </View>
      <View style={[styles.under, { backgroundColor: colors.border }]} />
    </View>
  );
}

/** Nothing signed up for yet: what this page is for, and the way to the events. */
function NothingPlanned({ onDiscover }: { onDiscover: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const week = flattenPages(useEvents().data);

  return (
    <View style={styles.nothing}>
      <View style={[styles.art, { backgroundColor: colors.tileLavender }]}>
        <Ionicons name="calendar-clear-outline" size={46} color={colors.primary} />
        <View style={[styles.artBadge, { backgroundColor: colors.surface }]}>
          <Ionicons name="add" size={20} color={colors.primary} />
        </View>
      </View>
      <AppText variant="title" align="center">
        {t('events.empty.goingTitle')}
      </AppText>
      <AppText color="textSecondary" align="center">
        {t('events.empty.going')}
      </AppText>
      <Button label={t('events.discoverEvents')} onPress={onDiscover} />
      <View style={styles.gapTop}>
        <ShareWeek events={week} />
      </View>
    </View>
  );
}

/** A short list of the next seven days, to send to a friend or a group. */
function ShareWeek({ events }: { events: Listed[] }) {
  const { t } = useTranslation();
  const time = useEventTime();

  function share() {
    const until = Date.now() + WEEK_MS;
    const lines = events
      .filter((event) => new Date(event.startsAt).getTime() < until)
      .slice(0, 10)
      .map((event) => `• ${event.title} (${time(event.startsAt)})`);
    void Share.share({
      message: lines.length
        ? [t('events.weekShare'), ...lines].join('\n')
        : t('events.weekShareNone'),
    });
  }

  return (
    <Button
      compact
      variant="secondary"
      icon="share-social-outline"
      label={t('events.shareWeekAction')}
      onPress={share}
    />
  );
}

const styles = StyleSheet.create({
  head: { gap: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { gap: GAP },
  flex: { flex: 1 },
  gapTop: { paddingTop: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 0 },
  close: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  category: { width: '25%', alignItems: 'center', gap: 6 },
  categoryIcon: {
    width: 56,
    height: 56,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rule: { height: 1, marginVertical: 6, marginHorizontal: 20 },
  schedule: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 62,
    marginHorizontal: 16,
    borderRadius: 999,
  },
  hosts: { flexDirection: 'row', gap: 8 },
  host: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 9, paddingHorizontal: 6 },
  under: { height: StyleSheet.hairlineWidth, marginHorizontal: 16, marginBottom: 14 },
  rank: {
    position: 'absolute',
    top: 6,
    end: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  scheduleTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accent: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 16 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  segments: {
    flex: 1,
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 999,
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    borderRadius: 999,
  },
  month: { gap: 12, paddingTop: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: { paddingTop: 12 },
  spinner: { margin: 28 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 24 },
  nothing: { alignItems: 'center', gap: 12, paddingTop: 44, paddingHorizontal: 40 },
  art: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  artBadge: {
    position: 'absolute',
    end: -4,
    bottom: -2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
