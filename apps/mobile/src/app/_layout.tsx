import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { unwrap } from '@gatherly/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { CrashGuard } from '@/components/CrashGuard';
import { UpdateRequired } from '@/components/UpdateRequired';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { areaFor } from '@/features/auth/auth-gate';
import { signOut } from '@/features/auth/queries';
import { IncomingCalls } from '@/features/calls/IncomingCalls';
import { useLaunchLink, usePush } from '@/features/notifications/push';
import { useMe } from '@/features/profile/queries';
import { voice } from '@/features/voice/session';
import { WithVoiceCard } from '@/features/voice/VoiceCard';
import { initI18n } from '@/i18n';
import { watchAppFocus } from '@/lib/app-focus';
import { useQuery } from '@/lib/query';
import { createQueryClient } from '@/lib/query-client';
import { prefs, usePrefs } from '@/lib/prefs';
import { publicApi } from '@/lib/public-api';
import { session } from '@/lib/session';
import { isVersionSupported } from '@/lib/version';
import { ThemeProvider, useTheme } from '@/theme/theme';

void SplashScreen.preventAutoHideAsync();

const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

/**
 * Asks the server for the minimum supported version and shows the "please update" screen when this
 * build is older. If the server cannot be reached we let the user in: offline must not lock anyone out.
 */
function VersionGate({ children }: { children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ['meta', 'app-config'],
    queryFn: async () => unwrap(await publicApi.GET('/v1/meta/app-config')),
  });
  if (data && !isVersionSupported(APP_VERSION, data.minSupportedAppVersion))
    return <UpdateRequired />;
  return <>{children}</>;
}

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

/**
 * The navigator paints behind every screen and shows through the tab bar's round corners.
 * Without our colours it uses its own light grey, also in dark mode.
 */
function NavigationColors({ children }: { children: ReactNode }) {
  const { colors, scheme } = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <NavigationTheme
      value={{
        ...base,
        colors: {
          ...base.colors,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
          primary: colors.primary,
        },
      }}
    >
      {children}
    </NavigationTheme>
  );
}

/** Decides which part of the app is shown from the sign-in state. Unlisted screens do not exist for that state. */
function Navigator() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const area = areaFor(state);

  // Signed in on a fresh launch: ask the server who we are (this also tells us the approval status).
  const me = useMe({ enabled: state.status === 'signed_in' });
  usePush(area === 'app');
  useLaunchLink(area === 'app');
  useEffect(() => {
    if (area !== 'splash') void SplashScreen.hideAsync();
  }, [area]);

  // Signed in, but the profile could not be loaded (offline, server down): do not strand the person on a blank screen.
  if (area === 'splash' && state.status === 'signed_in' && me.isError) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: 24,
          backgroundColor: colors.background,
        }}
      >
        <AppText align="center">{t('errors.network')}</AppText>
        <Button label={t('common.retry')} onPress={() => void me.refetch()} />
        <Button label={t('settings.logOut')} variant="secondary" onPress={() => void signOut()} />
      </View>
    );
  }
  if (area === 'splash') return null;

  const pendingOrApp = area === 'pending' || area === 'app';
  return (
    <>
      {area === 'app' ? <IncomingCalls /> : null}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={area === 'auth'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>

        <Stack.Protected guard={area === 'onboarding'}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>

        <Stack.Protected guard={area === 'pending'}>
          <Stack.Screen name="pending" />
        </Stack.Protected>

        {/* Finishing the profile is allowed while waiting for approval. */}
        <Stack.Protected guard={pendingOrApp}>
          <Stack.Screen name="verify-email" />
          <Stack.Screen name="profile/edit" />
          <Stack.Screen name="profile/change-request" />
          <Stack.Screen name="settings/delete-account" />
        </Stack.Protected>

        <Stack.Protected guard={area === 'app'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="profile/add-friends" />
          <Stack.Screen name="connections/index" />
          <Stack.Screen name="connections/requests" />
          <Stack.Screen name="connections/blocked" />
          <Stack.Screen name="users/[id]/index" />
          <Stack.Screen name="users/[id]/activity" />
          <Stack.Screen name="circles/new" />
          <Stack.Screen name="circles/mine" />
          <Stack.Screen name="circles/[id]/index" />
          <Stack.Screen name="circles/[id]/edit" />
          <Stack.Screen name="circles/[id]/invite" />
          <Stack.Screen name="circles/[id]/members" />
          <Stack.Screen name="circles/[id]/removed" />
          <Stack.Screen name="circles/[id]/requests" />
          <Stack.Screen name="circles/[id]/voice" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="posts/new" />
          <Stack.Screen name="posts/[id]/index" />
          <Stack.Screen name="posts/[id]/likes" />
          <Stack.Screen name="posts/[id]/clip" options={{ animation: 'fade' }} />
          <Stack.Screen name="plans/new" />
          <Stack.Screen name="plans/[id]/index" />
          <Stack.Screen name="plans/[id]/requests" />
          <Stack.Screen name="search" />
          <Stack.Screen name="events/new" />
          <Stack.Screen name="events/[id]/index" />
          <Stack.Screen name="events/[id]/pay" />
          <Stack.Screen name="events/[id]/refund" />
          <Stack.Screen name="events/[id]/guests" />
          <Stack.Screen name="events/[id]/edit" />
          <Stack.Screen name="events/[id]/compliments" />
          <Stack.Screen name="compliments" />
          <Stack.Screen name="tickets" />
          <Stack.Screen name="chats/new" />
          <Stack.Screen name="chats/new-group" />
          <Stack.Screen name="chats/[id]/index" />
          <Stack.Screen name="chats/[id]/info" />
          <Stack.Screen name="games/[id]" />
          <Stack.Screen name="calls/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="thrift/sell" />
          <Stack.Screen name="thrift/mine" />
          <Stack.Screen name="thrift/[id]" />
          <Stack.Screen name="promos" />
          <Stack.Screen name="support" />
          <Stack.Screen name="recap" />
          <Stack.Screen name="payout-account" />
          <Stack.Screen name="saved" />
          <Stack.Screen name="my-content" />
          <Stack.Screen name="activity/index" />
          <Stack.Screen name="activity/[list]" />
          <Stack.Screen name="settings/index" />
          <Stack.Screen name="verify" />
          <Stack.Screen name="face-check" />
          <Stack.Screen name="settings/change-password" />
          <Stack.Screen name="settings/login-methods" />
          <Stack.Screen name="settings/refund" />
          <Stack.Screen name="meet/liked" />
          <Stack.Screen name="meet/plans" />
          <Stack.Screen name="meet/plus" />
          <Stack.Screen name="meet/premium" />
          <Stack.Screen name="meet/boost" />
          <Stack.Screen name="meet/viewers" />
          <Stack.Screen name="meet/preview" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

function Themed({ children }: { children: ReactNode }) {
  const { darkMode } = usePrefs();
  return (
    <ThemeProvider scheme={darkMode === 'system' ? undefined : darkMode}>{children}</ThemeProvider>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  // However a session ends (log out, a ban, signed out from another phone), nothing that person saw
  // may be there for whoever signs in next.
  useEffect(
    () =>
      session.subscribe(() => {
        if (session.getState().status !== 'signed_out') return;
        queryClient.clear();
        voice.end();
      }),
    [queryClient],
  );
  useEffect(watchAppFocus, []);
  const [booted, setBooted] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // Order matters: preferences (language, theme) first, then translations and layout direction, then the saved sign-in.
  useEffect(() => {
    void (async () => {
      const saved = await prefs.load();
      initI18n(saved.language);
      await session.bootstrap();
      setBooted(true);
    })();
  }, []);

  // A missing font must never block the app; the system font is the fallback.
  if (!booted || !(fontsLoaded || fontError)) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Themed>
            <ThemedStatusBar />
            <VersionGate>
              <NavigationColors>
                <CrashGuard>
                  <WithVoiceCard>
                    <Navigator />
                  </WithVoiceCard>
                </CrashGuard>
              </NavigationColors>
            </VersionGate>
          </Themed>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
