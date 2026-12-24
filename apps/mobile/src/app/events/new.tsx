import { useLocalSearchParams } from 'expo-router';
import { CreateEvent } from '@/features/events/CreateEvent';

export default function NewEventScreen() {
  const { circleId, from } = useLocalSearchParams<{ circleId?: string; from?: string }>();
  return <CreateEvent circleId={circleId} from={from} />;
}
