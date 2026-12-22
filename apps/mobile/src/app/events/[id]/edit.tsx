import { useLocalSearchParams } from 'expo-router';
import { EditEvent } from '@/features/events/EditEvent';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditEvent eventId={id} />;
}
