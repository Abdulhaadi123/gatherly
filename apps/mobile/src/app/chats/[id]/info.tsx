import { useLocalSearchParams } from 'expo-router';
import { ChatInfo } from '@/features/chat/ChatInfo';

export default function ChatInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatInfo chatId={id} />;
}
