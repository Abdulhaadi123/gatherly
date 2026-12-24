import { type Href, router } from 'expo-router';
import { Linking } from 'react-native';
import { routeFromNotification } from '@/features/notifications/routes';

/** Follows a link the team put on a card: a screen of the app we know, or a web page over https. */
export function openLink(link: string): void {
  const route = routeFromNotification({ route: link });
  if (route) router.push(route as Href);
  else if (link.startsWith('https://')) void Linking.openURL(link);
}
