import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CircleTile } from '@/features/circles/components';
import { PersonRow } from '@/features/friends/components';
import { PlanCard } from '@/features/plans/PlanCard';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { useSavedCircles, useSavedPeople, useSavedPlans } from './queries';

export type SavedSection = 'circles' | 'plans' | 'people';

/** How many of each kind the overview shows before "See all". */
const PREVIEW = 3;

/** The newest few bookmarks of every kind on one page. */
export function AllSaved({ onSeeAll }: { onSeeAll: (section: SavedSection) => void }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const circles = useSavedCircles();
  const plans = useSavedPlans();
  const people = useSavedPeople();

  const circleItems = flattenPages(circles.data).slice(0, PREVIEW);
  const planItems = flattenPages(plans.data).slice(0, PREVIEW);
  const personItems = flattenPages(people.data).slice(0, PREVIEW);
  const loading = circles.isPending || plans.isPending || people.isPending;
  const failed = [circles, plans, people].find((query) => query.isError);
  const nothing = circleItems.length + planItems.length + personItems.length === 0;

  const heading = (section: SavedSection) => (
    <View style={styles.heading}>
      <AppText variant="heading" style={styles.flex}>
        {t(`saved.tabs.${section}`)}
      </AppText>
      <Pressable accessibilityRole="button" onPress={() => onSeeAll(section)} hitSlop={10}>
        <AppText variant="bodyStrong" color="primary">
          {t('saved.seeAll')}
        </AppText>
      </Pressable>
    </View>
  );

  return (
    <ScrollView
      contentContainerStyle={{
        gap: 12,
        paddingHorizontal: layout.screenPadding,
        paddingBottom: insets.bottom + 24,
      }}
    >
      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}
      {!loading && nothing && failed ? <ListStatus query={failed} emptyText="" /> : null}
      {!loading && nothing && !failed ? (
        <View style={styles.nothing}>
          <Ionicons name="bookmark-outline" size={40} color={colors.primary} />
          <AppText variant="heading" align="center">
            {t('saved.nothingTitle')}
          </AppText>
          <AppText color="textSecondary" align="center">
            {t('saved.empty.all')}
          </AppText>
          <Button
            label={t('saved.explore')}
            onPress={() => router.push('/discover?tab=circles' as Href)}
          />
        </View>
      ) : null}
      {circleItems.length > 0 ? heading('circles') : null}
      {circleItems.map((circle) => (
        <CircleTile key={circle.id} circle={circle} />
      ))}
      {planItems.length > 0 ? heading('plans') : null}
      {planItems.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
      {personItems.length > 0 ? heading('people') : null}
      {personItems.map((person) => (
        <PersonRow key={person.id} user={person} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  spinner: { marginTop: 40 },
  nothing: { alignItems: 'center', gap: 12, marginTop: 28, paddingHorizontal: 12 },
});
