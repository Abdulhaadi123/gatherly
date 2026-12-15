import { unwrap } from '@gatherly/api-client';
import * as SecureStore from 'expo-secure-store';
import {
  SessionManager,
  type StoredSession,
  type TokenStorage,
} from '@/features/auth/session-manager';
import { publicApi } from './public-api';

const KEY = 'gatherly.session.v1';

/** Tokens live in the phone's secure storage (Keychain / Keystore), never in plain app storage. */
const secureTokenStorage: TokenStorage = {
  async load() {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  },
  async save(session) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  },
  async clear() {
    await SecureStore.deleteItemAsync(KEY);
  },
};

/** The one sign-in state of the whole app. */
export const session = new SessionManager({
  storage: secureTokenStorage,
  refreshRequest: async (refreshToken) =>
    unwrap(await publicApi.POST('/v1/auth/refresh', { body: { refreshToken } })),
});
