import { isRunningInExpoGo } from 'expo';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { type Href, router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Linking, Platform } from 'react-native';
import { api, request } from '@/lib/api';
import { prefs } from '@/lib/prefs';
import { pathOfLink, routeFromNotification } from './routes';

/** Expo Go on Android cannot receive pushes and the web has none: the module is not even loaded. */
const SUPPORTED = Platform.OS !== 'web' && !(Platform.OS === 'android' && isRunningInExpoGo());
const load = () => (SUPPORTED ? import('expo-notifications') : Promise.resolve(null));

/** Set by `eas init`. Without it there is no push address, so permission is not even asked. */
const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)
  ?.projectId;

/** Whether this copy of the app can receive pushes at all, so it may offer them. */
export const CAN_PUSH = SUPPORTED && Boolean(projectId);

/**
 * Asks for permission and tells the server where to reach this phone. True when it is reachable;
 * a phone that said no for good can be asked only in its own settings.
 */
export async function enablePush(): Promise<boolean> {
  const Notifications = await load();
  return Notifications ? register(Notifications) : false;
}

async function register(Notifications: typeof import('expo-notifications')): Promise<boolean> {
  if (!projectId) return false;
  // Android shows its permission prompt only once a channel exists.
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Gatherly',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const known = await Notifications.getPermissionsAsync();
  const granted =
    known.granted || (known.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
  if (!granted) return false;
  const { data: pushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
  const device = await request(() =>
    api.POST('/v1/devices', {
      body: {
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        pushToken,
        appVersion: Constants.expoConfig?.version,
      },
    }),
  );
  await prefs.set({ deviceId: device.id });
  return true;
}

/** Stops pushes to this phone. Call while still signed in. */
export async function unregisterPush(): Promise<void> {
  const { deviceId } = prefs.get();
  if (!deviceId) return;
  await api
    .DELETE('/v1/devices/{id}', { params: { path: { id: deviceId } } })
    .catch(() => undefined);
  await prefs.set({ deviceId: null });
}

/** Signed in: registers the phone, shows banners in the app and opens what a tapped push is about. */
export function usePush(active: boolean): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let remove: (() => void) | undefined;
    void (async () => {
      const Notifications = await load();
      if (!Notifications || stopped) return;
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      });
      const open = (response: import('expo-notifications').NotificationResponse) => {
        const route = routeFromNotification(response.notification.request.content.data ?? null);
        if (!route) return;
        // The push says something changed: the page it opens may already be on screen.
        void queryClient.invalidateQueries();
        router.navigate(route as Href);
      };
      // The tap that started the app happened before anyone was listening.
      const launched = Notifications.getLastNotificationResponse();
      if (launched) {
        open(launched);
        Notifications.clearLastNotificationResponse();
      }
      const listener = Notifications.addNotificationResponseReceivedListener(open);
      remove = () => listener.remove();
      // No push address yet (no network, no Play services): the app works the same without it.
      await register(Notifications).catch(() => undefined);
    })();
    return () => {
      stopped = true;
      remove?.();
    };
  }, [active, queryClient]);
}

/**
 * A link that started the app arrives while the sign-in is still being read, before its screen
 * exists. Open it once the app is ready.
 */
export function useLaunchLink(ready: boolean): void {
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    void Linking.getInitialURL().then((url) => {
      const route = url ? routeFromNotification({ route: pathOfLink(url) }) : null;
      if (route) router.navigate(route as Href);
    });
  }, [ready]);
}
