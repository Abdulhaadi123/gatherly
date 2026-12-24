import { useLocalSearchParams } from 'expo-router';
import { GameScreen } from '@/features/games/GameScreen';

export default function Game() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A rematch replaces the game on this screen: nothing of the old one may stay.
  return <GameScreen key={id} gameId={id} />;
}
