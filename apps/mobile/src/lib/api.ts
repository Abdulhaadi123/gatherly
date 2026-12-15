import { createApiClient } from '@gatherly/api-client';
import { createRequest } from '@/features/auth/request';
import { i18n } from '@/i18n';
import { API_URL } from './public-api';
import { session } from './session';

export { API_URL };

/** Calls that need a signed-in person. The access token is attached (and refreshed) automatically. */
export const api = createApiClient({
  baseUrl: API_URL,
  getAccessToken: () => session.getAccessToken(),
  getLanguage: () => i18n.language,
});

/**
 * Use for every call: `request(() => api.GET('/v1/me'))` gives the data or throws an `ApiError`
 * with a stable `code` to branch on. Handles token refresh and ended sessions.
 */
export const request = createRequest({
  refresh: () => session.refresh(),
  onSignedOut: () => void session.signOut(),
});
