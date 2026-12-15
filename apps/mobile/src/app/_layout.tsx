import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { unwrap } from '@gatherly/api-client';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UpdateRequired } from '@/components/UpdateRequired';
import { initI18n } from '@/i18n';
import { api } from '@/lib/api';
import { createQueryClient } from '@/lib/query-client';
import { isVersionSupported } from '@/lib/version';
import { ThemeProvider, useTheme } from '@/theme/theme';

void SplashScreen.preventAutoHideAsync();

// Language and layout direction must be set before the first screen renders.
initI18n();

const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

/**
 * Asks the server for the minimum supported version and shows the
 * "please update" screen when this build is older. If the server cannot be
 * reached we let the user in: being offline must not lock anyone out.
 */
function VersionGate({ children }: { children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ['meta', 'app-config'],
    queryFn: async () => unwrap(await api.GET('/v1/meta/app-config')),
  });

  if (data && !isVersionSupported(APP_VERSION, data.minSupportedAppVersion)) {
    return <UpdateRequired />;
  }
  return <>{children}</>;
}

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // A missing font must never block the app; the system font is the fallback.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <ThemedStatusBar />
            <VersionGate>
              <Stack screenOptions={{ headerShown: false }} />
            </VersionGate>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
