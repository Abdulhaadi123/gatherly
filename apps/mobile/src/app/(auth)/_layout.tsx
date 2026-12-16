import { Stack } from 'expo-router';

/** The sign-in flow always starts at the welcome screen, whatever screen was open last. */
export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
