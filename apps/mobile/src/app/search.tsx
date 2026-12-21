import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { CircleTile } from '@/features/circles/components';
import { EventCard } from '@/features/events/EventCard';
import { useEvents } from '@/features/events/queries';
import { PlanCard } from '@/features/plans/PlanCard';
import { useMe } from '@/features/profile/queries';
import { api, request } from '@/lib/api';
import { flattenPages, pagedQuery } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

type Tab = 'all' | 'plans' | 'events' | 'circles';
const TABS: Tab[] = ['all', 'plans', 'events', 'circles'];
const TOPICS = ['coffee', 'boardGames', 'art', 'sports'] as const;
const TOPIC_TILE = {
  coffee: 'tilePeach',
  boardGames: 'tileLavender',
  art: 'tilePink',
  sports: 'tileMint',
} as const;
const MIN_QUERY = 2;
const GAP = 14;

/** The text once the person has stopped typing for a moment, so each letter is not a request. */
function useSettled(value: string, delayMs = 350): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/** Search the person's own city for plans and circles. */
export default function SearchScreen() {
  const { colors, layout, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cityId = useMe().data?.city?.id;
  const [text, setText] = useState('');
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(TABS.find((key) => key === asked) ?? 'all');
  const q = useSettled(text.trim());
  const enabled = q.length >= MIN_QUERY && Boolean(cityId);
  // A shortcut's word also finds things of that kind, not only ones with the word in their name.
  const topic = TOPICS.find((key) => t(`search.topics.${key}`) === q);

  const plans = useInfiniteQuery({
    ...pagedQuery(['plans', 'list', 'search', q], (cursor) =>
      request(() => api.GET('/v1/plans', { params: { query: { q, topic, cursor, limit: 20 } } })),
    ),
    enabled,
  });
  const circles = useInfiniteQuery({
    ...pagedQuery(['circles', 'search', q, cityId], (cursor) =>
      request(() =>
        api.GET('/v1/circles', {
          params: { query: { q, topic, cityId, includeJoined: true, cursor, limit: 20 } },
        }),
      ),
    ),
    enabled,
  });

  const events = useEvents({ q, topic }, enabled);
  const foundEvents = flattenPages(events.data);
  const foundPlans = flattenPages(plans.data);
  const foundCircles = flattenPages(circles.data);
  const showPlans = tab === 'all' || tab === 'plans';
  const showCircles = tab === 'all' || tab === 'circles';
  const showEvents = tab === 'all' || tab === 'events';
  const loading =
    enabled &&
    ((showPlans && plans.isPending) ||
      (showCircles && circles.isPending) ||
      (showEvents && events.isPending));
  const nothing =
    enabled &&
    !loading &&
    (!showPlans || foundPlans.length === 0) &&
    (!showCircles || foundCircles.length === 0) &&
    (!showEvents || foundEvents.length === 0);
  const tileWidth = Math.floor((width - layout.screenPadding * 2 - GAP) / 2);
  const size = layout.minTouchTarget + 4;
  const cancel = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.bar, { paddingHorizontal: layout.screenPadding }]}>
        <View
          style={[
            styles.field,
            {
              height: size,
              borderRadius: radius.pill,
              borderColor: colors.primary,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Ionicons name="search" size={20} color={colors.textSecondary} />
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            returnKeyType="search"
            maxLength={60}
            placeholder={t('search.placeholder')}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('search.placeholder')}
            style={[
              styles.input,
              {
                color: colors.text,
                fontFamily: fontFamily.regular,
                textAlign: I18nManager.isRTL ? 'right' : 'left',
              },
            ]}
          />
          {text ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('search.clear')}
              onPress={() => setText('')}
              hitSlop={10}
            >
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" onPress={cancel} hitSlop={8}>
          <AppText variant="bodyStrong" color="primary">
            {t('common.cancel')}
          </AppText>
        </Pressable>
      </View>

      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map((key) => (
          <Chip
            soft
            key={key}
            label={t(`search.tabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {!enabled ? (
          <>
            <AppText variant="label" color="textSecondary">
              {t('search.explore')}
            </AppText>
            <View style={styles.topics}>
              {TOPICS.map((topic) => (
                <Pressable
                  key={topic}
                  accessibilityRole="button"
                  onPress={() => setText(t(`search.topics.${topic}`))}
                  style={[
                    styles.topic,
                    { backgroundColor: colors[TOPIC_TILE[topic]], borderRadius: radius.pill },
                  ]}
                >
                  <AppText variant="bodyStrong" style={{ color: colors.text }}>
                    {t(`search.topics.${topic}`)}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <AppText color="textSecondary">{t('search.hint')}</AppText>
          </>
        ) : null}
        {loading ? <ActivityIndicator color={colors.primary} style={styles.message} /> : null}
        {nothing ? (
          <AppText color="textSecondary" align="center" style={styles.message}>
            {t('search.nothing', { query: q })}
          </AppText>
        ) : null}

        {enabled && showPlans && foundPlans.length > 0 ? (
          <>
            <AppText variant="heading">{t('search.tabs.plans')}</AppText>
            {foundPlans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
            {plans.hasNextPage ? (
              <Chip label={t('plans.showMore')} onPress={() => void plans.fetchNextPage()} />
            ) : null}
          </>
        ) : null}

        {enabled && showEvents && foundEvents.length > 0 ? (
          <>
            <AppText variant="heading">{t('search.tabs.events')}</AppText>
            {foundEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
            {events.hasNextPage ? (
              <Chip label={t('events.showMore')} onPress={() => void events.fetchNextPage()} />
            ) : null}
          </>
        ) : null}

        {enabled && showCircles && foundCircles.length > 0 ? (
          <>
            <AppText variant="heading">{t('search.tabs.circles')}</AppText>
            <View style={styles.grid}>
              {foundCircles.map((circle) => (
                <CircleTile key={circle.id} circle={circle} width={tileWidth} />
              ))}
            </View>
            {circles.hasNextPage ? (
              <Chip label={t('search.moreCircles')} onPress={() => void circles.fetchNextPage()} />
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  round: { alignItems: 'center', justifyContent: 'center' },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    paddingHorizontal: 14,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 0 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  content: { gap: 14, paddingTop: 4 },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  topic: { paddingHorizontal: 18, paddingVertical: 12 },
  message: { marginTop: 36 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 22 },
});
