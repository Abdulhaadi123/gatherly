import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { CircleTile } from '@/features/circles/components';
import { PersonRow } from '@/features/friends/components';
import { PlanCard } from '@/features/plans/PlanCard';
import { AllSaved } from '@/features/saved/AllSaved';
import { useSavedCircles, useSavedPeople, useSavedPlans } from '@/features/saved/queries';
import { useTheme } from '@/theme/theme';

type Tab = 'all' | 'circles' | 'plans' | 'people';
const TABS: Tab[] = ['all', 'circles', 'plans', 'people'];

/** Everything the person bookmarked, by kind. */
export default function SavedScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('all');
  const circles = useSavedCircles();
  const plans = useSavedPlans();
  const people = useSavedPeople();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('saved.title')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map((key) => (
          <Chip
            key={key}
            label={t(`saved.tabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      {tab === 'all' ? (
        <AllSaved onSeeAll={setTab} />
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
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
});
