import { createApiClient } from '@gatherly/api-client';
import { i18n } from '@/i18n';

/**
 * Android emulator reaches the host machine at 10.0.2.2. Real builds set
 * EXPO_PUBLIC_API_URL (see .env.example); it is inlined at build time.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';

export const api = createApiClient({
  baseUrl: API_URL,
  // Phase 1 replaces this with the token kept in expo-secure-store.
  getAccessToken: () => null,
  getLanguage: () => i18n.language,
});
