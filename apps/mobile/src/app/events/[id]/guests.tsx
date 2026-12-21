import { useLocalSearchParams } from 'expo-router';
import { GuestList } from '@/features/events/GuestList';

export default function EventGuestsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GuestList eventId={id} />;
}
