import { useLocalSearchParams } from 'expo-router';
import { EventWizard } from '@/features/events/EventWizard';

export default function NewEventScreen() {
  const { circleId, from } = useLocalSearchParams<{ circleId?: string; from?: string }>();
  return <EventWizard circleId={circleId} from={from} />;
}
