import { type Href, router } from 'expo-router';
import { cloneElement, type ReactElement } from 'react';
import type { PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useUnreadChats } from '@/features/chat/queries';
import { useMeetStatus } from '@/features/meet/queries';
import { useMyPhoto } from '@/features/profile/queries';
import { MeetButton, TabBarContainer, TabButton } from './tab-bar';

interface TabItem {
  /** The route's file in the tabs folder. */
  name: string;
  href: Href;
  button: ReactElement<PressableProps>;
}

/** The five tabs with their badges, for the bar itself and for its copy on other pages. */
export function useTabItems(): TabItem[] {
  const { t } = useTranslation();
  const unreadChats = useUnreadChats().data?.count ?? 0;
  const likedYou = useMeetStatus().data?.likedYouCount ?? 0;
  const myPhoto = useMyPhoto();
  return [
    {
      name: 'index',
      href: '/',
      button: <TabButton label={t('tabs.home')} icon="home-outline" iconActive="home" />,
    },
    {
      name: 'discover',
      href: '/discover',
      button: <TabButton label={t('tabs.discover')} icon="compass-outline" iconActive="compass" />,
    },
    {
      name: 'meet',
      href: '/meet',
      button: <MeetButton label={t('tabs.meet')} badge={likedYou} />,
    },
    {
      name: 'chat',
      href: '/chat',
      button: (
        <TabButton
          label={t('tabs.chat')}
          icon="chatbubble-ellipses-outline"
          iconActive="chatbubble-ellipses"
          badge={unreadChats}
        />
      ),
    },
    {
      name: 'profile',
      href: '/profile',
      button: (
        <TabButton
          label={t('tabs.profile')}
          icon="person-circle-outline"
          iconActive="person-circle"
          avatarUri={myPhoto}
        />
      ),
    },
  ];
}

/** The same bar on a page above the tabs: none of them is open, and each leads back to it. */
export function TabBarLinks() {
  return (
    <TabBarContainer>
      {useTabItems().map(({ name, href, button }) =>
        cloneElement(button, { key: name, onPress: () => router.dismissTo(href) }),
      )}
    </TabBarContainer>
  );
}
