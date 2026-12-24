import { useLocalSearchParams } from 'expo-router';
import { VoiceRoomScreen } from '@/features/voice/VoiceRoomScreen';

/** The voice room of a circle, for whoever is in it. */
export default function CircleVoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <VoiceRoomScreen circleId={id} />;
}
