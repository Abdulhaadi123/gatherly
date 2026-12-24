import { useLocalSearchParams } from 'expo-router';
import { ActivityScreen } from '@/features/profile/ActivityScreen';

export default function UserActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ActivityScreen userId={id} />;
}
