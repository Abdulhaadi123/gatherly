import { type Href, router } from 'expo-router';
import { useChat } from '@/features/chat/queries';
import type { Game } from './queries';

/** From a game back to the chat it belongs to. */
export const toChat = (game: Game) => router.replace(`/chats/${game.conversationId}` as Href);

/** Who has to accept my challenge: clear in a chat with one person; elsewhere the first one does. */
export function useAsked(game: Game): { name: string; photo: string | null } | null {
  const chat = useChat(game.conversationId).data;
  const open = game.status === 'CHALLENGE_OPEN' && game.mySeat !== null;
  return open && chat?.kind === 'direct' ? { name: chat.title, photo: chat.imageUrl } : null;
}
