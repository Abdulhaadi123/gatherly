import { useLocalSearchParams } from 'expo-router';
import { RefundScreen } from '@/features/events/RefundScreen';

export default function EventRefundScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RefundScreen eventId={id} />;
}
