import { useLocalSearchParams } from 'expo-router';
import { EditCircle } from '@/features/circles/EditCircle';

export default function EditCircleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditCircle circleId={id} />;
}
