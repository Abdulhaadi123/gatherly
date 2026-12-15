import { ApiError, unwrap } from '@gatherly/api-client';

type Call<T> = () => Promise<{ data?: T; error?: unknown; response: Response }>;

interface Hooks {
  /** Gets a fresh access token. Throws if the phone should sign out. */
  refresh: () => Promise<unknown>;
  /** The server says this sign-in is over (banned, signed out elsewhere): leave the app. */
  onSignedOut: () => void;
}

/** Codes that mean "this account/session no longer works", as opposed to "try again". */
const ENDED = new Set([
  'session_revoked',
  'account_unavailable',
  'account_banned',
  'account_suspended',
  'invalid_refresh_token',
]);

/**
 * Wraps a typed API call: returns the data or throws an ApiError carrying a stable `code`.
 * An expired access token is refreshed and the call retried once, invisibly. A session that the
 * server has ended signs the phone out.
 */
export function createRequest({ refresh, onSignedOut }: Hooks) {
  return async function request<T>(call: Call<T>): Promise<T> {
    try {
      return unwrap(await call());
    } catch (error) {
      if (error instanceof ApiError && error.code === 'token_expired') {
        await refresh();
        return unwrap(await call());
      }
      if (error instanceof ApiError && ENDED.has(error.code)) onSignedOut();
      throw error;
    }
  };
}
