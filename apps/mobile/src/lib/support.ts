import { Linking } from 'react-native';

/** Unset until the team has an address: whatever offers to write to support is hidden then. */
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;

/** Opens the phone's mail app with a letter to the team. */
export const writeToSupport = (subject: string) =>
  void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`);
