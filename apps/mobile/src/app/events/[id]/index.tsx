import { useLocalSearchParams } from 'expo-router';
import { EventDetail } from '@/features/events/EventDetail';

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventDetail eventId={id} />;
}
