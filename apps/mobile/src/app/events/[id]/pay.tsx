import { useLocalSearchParams } from 'expo-router';
import { PayScreen } from '@/features/events/PayScreen';

export default function EventPayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PayScreen eventId={id} />;
}
