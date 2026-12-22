import { useLocalSearchParams } from 'expo-router';
import { Conversation } from '@/features/chat/Conversation';

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Conversation chatId={id} />;
}
