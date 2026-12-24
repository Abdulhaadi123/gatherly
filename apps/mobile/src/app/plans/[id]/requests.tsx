import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { JoinRequests } from '@/features/friends/JoinRequests';
import { useDecidePlanRequest, usePlanRequests } from '@/features/plans/queries';

/** People asking to join my plan. */
export default function PlanRequestsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  return (
    <JoinRequests
      title={t('plans.requestsTitle')}
      emptyText={t('plans.noRequests')}
      list={usePlanRequests(id)}
      decide={useDecidePlanRequest(id)}
    />
  );
}
