import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { EventCard } from '@/features/events/EventCard';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { CircleTile } from '@/features/circles/components';
import { PersonRow } from '@/features/friends/components';
import { PlanCard } from '@/features/plans/PlanCard';
import { AllSaved } from '@/features/saved/AllSaved';
import {
  useSavedCircles,
  useSavedEvents,
  useSavedPeople,
  useSavedPlans,
  useSavedSummary,
} from '@/features/saved/queries';
import { useTheme } from '@/theme/theme';

type Tab = 'all' | 'circles' | 'events' | 'plans' | 'people';
const TABS: Tab[] = ['all', 'circles', 'events', 'plans', 'people'];

/** Everything the person bookmarked, by kind. */
export default function SavedScreen() {
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('all');
  const circles = useSavedCircles();
  const plans = useSavedPlans();
  const people = useSavedPeople();
  const events = useSavedEvents();
  const summary = useSavedSummary();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('saved.title')} />
      <View style={{ paddingHorizontal: layout.screenPadding }}>
        <View
          style={[
            styles.intro,
            { backgroundColor: colors.surface, borderRadius: radius.lg },
            shadow.card,
          ]}
        >
          <AppText variant="title">{t('saved.introTitle')}</AppText>
          <AppText color="textSecondary">{t('saved.introBody')}</AppText>
          <View style={styles.stats}>
            {[
              { value: summary.data ? String(summary.data.total) : '…', label: t('saved.count') },
              { value: t(`saved.tabs.${tab}`), label: t('saved.currentView') },
            ].map((stat) => (
              <View key={stat.label} style={[styles.stat, { borderColor: colors.border }]}>
                <AppText variant="title" numberOfLines={1}>
                  {stat.value}
                </AppText>
                <AppText variant="label" color="textSecondary">
                  {stat.label}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}
        >
          {TABS.map((key) => (
            <Chip
              key={key}
              label={t(`saved.tabs.${key}`)}
              selected={tab === key}
              onPress={() => setTab(key)}
            />
          ))}
        </ScrollView>
      </View>
      {tab === 'all' ? (
        <AllSaved onSeeAll={setTab} />
      ) : tab === 'events' ? (
        <PagedList
          query={events}
          keyOf={(event) => event.id}
          emptyText={t('saved.empty.events')}
          render={(event) => <EventCard event={event} />}
        />
      ) : tab === 'circles' ? (
        <PagedList
          query={circles}
          keyOf={(circle) => circle.id}
          render={(circle) => (
            <CircleTile circle={circle} width={width - layout.screenPadding * 2} />
          )}
          emptyText={t('saved.empty.circles')}
        />
      ) : tab === 'plans' ? (
        <PagedList
          query={plans}
          keyOf={(plan) => plan.id}
          render={(plan) => <PlanCard plan={plan} />}
          emptyText={t('saved.empty.plans')}
        />
      ) : (
        <PagedList
          query={people}
          keyOf={(person) => person.id}
          render={(person) => <PersonRow user={person} />}
          emptyText={t('saved.empty.people')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { gap: 8, paddingVertical: 12 },
  intro: { padding: 18, gap: 8 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 4 },
  stat: { flex: 1, padding: 12, borderWidth: 1, borderRadius: 14, gap: 2 },
});
