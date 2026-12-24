import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { DeletePlan } from './DeletePlan';
import { openPlan } from './PlanCard';
import type { Plan } from './queries';

/** One of my plans under "My content": how it is doing, a way to it and a way to take it back. */
export function MyPlanCard({ plan }: { plan: Plan }) {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const posted = new Date(plan.createdAt).toLocaleDateString(i18n.language, {
    dateStyle: 'medium',
  });

  return (
    <Card style={styles.card}>
      {deleting ? <DeletePlan planId={plan.id} onClose={() => setDeleting(false)} /> : null}
      <AppText variant="heading">{plan.title}</AppText>
      <AppText color="textSecondary">{plan.circle?.name ?? cityName(plan.city)}</AppText>
      <View style={styles.facts}>
        <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.textSecondary} />
        <AppText variant="caption" color="textSecondary">
          {t('plans.deck.interested', { count: plan.interestedCount })}
        </AppText>
        <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
        <AppText variant="caption" color="textSecondary">
          {posted}
        </AppText>
      </View>
      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        <View style={styles.flex}>
          <Button
            compact
            variant="secondary"
            label={t('plans.view')}
            onPress={() => openPlan(plan.id)}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('plans.delete')}
          onPress={() => setDeleting(true)}
          style={styles.bin}
        >
          <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  flex: { flex: 1 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    marginTop: 6,
    paddingTop: 14,
  },
  bin: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
