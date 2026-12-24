import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useDecideRequest, useJoinRequests } from '@/features/circles/queries';
import { JoinRequests } from '@/features/friends/JoinRequests';

/** People waiting to join a circle that asks for approval. Only the people who run it can open this. */
export default function CircleRequestsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  return (
    <JoinRequests
      title={t('circles.requestsTitle')}
      emptyText={t('circles.noRequests')}
      list={useJoinRequests(id)}
      decide={useDecideRequest(id)}
    />
  );
}
