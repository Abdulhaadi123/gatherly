import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { usePublicProfile } from '@/features/friends/queries';
import { ACTIVITIES, type Activity, emptyDraft } from '@/features/plans/logic';
import { PlanWizard } from '@/features/plans/PlanWizard';
import { useTheme } from '@/theme/theme';

/**
 * Make a plan. `circleId` puts it inside a circle, `activity` starts from a suggestion, and
 * `friends` (the Home card) starts it as a friends-only plan. `with` tags the person of a chat.
 */
export default function NewPlanScreen() {
  const params = useLocalSearchParams<{
    circleId?: string;
    activity?: string;
    friends?: string;
    with?: string;
  }>();
  const { colors } = useTheme();
  const guest = usePublicProfile(params.with ?? '', params.with !== undefined);
  // The form is filled in once, so it waits until we know whether that person can be tagged.
  if (guest.isLoading) return <ActivityIndicator color={colors.primary} style={{ flex: 1 }} />;
  const tagged = guest.data?.relationship.state === 'connected' ? [guest.data.id] : [];
  return <Filled params={params} tagged={tagged} />;
}

function Filled({
  params,
  tagged,
}: {
  params: { circleId?: string; activity?: string; friends?: string };
  tagged: string[];
}) {
  const { t } = useTranslation();
  const [initial] = useState(() => {
    const activity = ACTIVITIES.find((a): a is Activity => a === params.activity) ?? null;
    return emptyDraft({
      activity,
      title: activity ? t(`plans.suggestion.${activity}`) : '',
      taggedFriendIds: tagged,
      friendsOnly: params.friends === '1',
    });
  });

  return <PlanWizard initial={initial} circleId={params.circleId} />;
}
