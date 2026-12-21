import { useLocalSearchParams } from 'expo-router';
import { EventWizard } from '@/features/events/EventWizard';

export default function NewEventScreen() {
  const { circleId } = useLocalSearchParams<{ circleId?: string }>();
  return <EventWizard circleId={circleId} />;
}
