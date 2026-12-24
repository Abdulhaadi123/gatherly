import { useLocalSearchParams } from 'expo-router';
import { EventCompliments } from '@/features/compliments/EventCompliments';

export default function EventComplimentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventCompliments eventId={id} />;
}
