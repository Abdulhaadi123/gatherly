import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ACTIVITIES, type Activity, emptyDraft } from '@/features/plans/logic';
import { PlanWizard } from '@/features/plans/PlanWizard';

/**
 * Make a plan. `circleId` puts it inside a circle, `activity` starts from a suggestion, and
 * `friends` (the Home card) starts it as a friends-only plan.
 */
export default function NewPlanScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ circleId?: string; activity?: string; friends?: string }>();
  const [initial] = useState(() => {
    const activity = ACTIVITIES.find((a): a is Activity => a === params.activity) ?? null;
    return emptyDraft({
      activity,
      title: activity ? t(`plans.suggestion.${activity}`) : '',
      friendsOnly: activity === null || params.friends === '1',
    });
  });

  return <PlanWizard initial={initial} circleId={params.circleId} />;
}
