import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { MeetButton, TabBarContainer, TabButton, useTabLabels } from '@/components/tab-bar';
import { useMe } from '@/features/profile/queries';

/**
 * Five tabs. Route files in this folder: index (Home), discover, meet, chat, profile.
 * The bar is custom so the middle "Meet" button can float above it.
 */
export default function TabsLayout() {
  const label = useTabLabels();
  const photos = useMe().data?.photos;
  const myPhoto = (photos?.find((p) => p.isMain) ?? photos?.[0])?.url;

  return (
    <Tabs>
      <TabSlot />
      <TabList asChild>
        <TabBarContainer>
          <TabTrigger name="index" href="/" asChild>
            <TabButton label={label.home} icon="home-outline" iconActive="home" />
          </TabTrigger>
          <TabTrigger name="discover" href="/discover" asChild>
            <TabButton label={label.discover} icon="compass-outline" iconActive="compass" />
          </TabTrigger>
          <TabTrigger name="meet" href="/meet" asChild>
            <MeetButton label={label.meet} />
          </TabTrigger>
          <TabTrigger name="chat" href="/chat" asChild>
            <TabButton
              label={label.chat}
              icon="chatbubble-ellipses-outline"
              iconActive="chatbubble-ellipses"
            />
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton
              label={label.profile}
              icon="person-circle-outline"
              iconActive="person-circle"
              avatarUri={myPhoto}
            />
          </TabTrigger>
        </TabBarContainer>
      </TabList>
    </Tabs>
  );
}
