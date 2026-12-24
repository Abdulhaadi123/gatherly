import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { useQueryClient } from '@tanstack/react-query';
import { TabBarContainer } from '@/components/tab-bar';
import { useTabItems } from '@/components/tabs';
import { live, useLive } from '@/features/chat/live';
import { refreshChatLists } from '@/features/chat/queries';
import { refreshBell } from '@/features/notifications/queries';

/**
 * Five tabs. Route files in this folder: index (Home), discover, meet, chat, profile.
 * The bar is custom so the middle "Meet" button can float above it.
 */
export default function TabsLayout() {
  const client = useQueryClient();
  const items = useTabItems();
  // Keeps the chat list, its badge and the bell current while any tab is open.
  useLive((event) => {
    // What arrives in the chat on the screen is read at once, and that refreshes them too.
    const elsewhere = event.type === 'inbox' && !live.isOpen(event.conversationId);
    if (elsewhere || event.type === 'resync') refreshChatLists(client);
    if (event.type === 'notice' || event.type === 'resync') refreshBell(client);
  });

  return (
    <Tabs>
      <TabSlot />
      <TabList asChild>
        <TabBarContainer>
          {items.map(({ name, href, button }) => (
            <TabTrigger key={name} name={name} href={href} asChild>
              {button}
            </TabTrigger>
          ))}
        </TabBarContainer>
      </TabList>
    </Tabs>
  );
}
