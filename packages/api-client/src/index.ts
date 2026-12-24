import createClient, { type ClientOptions, type Middleware } from 'openapi-fetch';
import type { components, paths } from './generated/schema';

export type { components, paths };

/** Shape of every error the API returns (see apps/api all-exceptions.filter). */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}

/** Thrown by `unwrap` so screens can branch on `error.code` instead of parsing text. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details?: unknown,
    /** Seconds the server asked for before the next try, when it was too busy. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Turns an openapi-fetch result into data or a thrown ApiError. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data !== undefined) return result.data;
  // 204 No Content (logout, delete ...): success with nothing to return.
  if (result.error === undefined && result.response?.ok) return undefined as T;
  const status = result.response?.status ?? 0;
  if (isApiErrorBody(result.error)) {
    const { code, message, requestId, details } = result.error.error;
    const wait = Number(result.response?.headers?.get('retry-after'));
    throw new ApiError(status, code, message, requestId, details, wait > 0 ? wait : undefined);
  }
  throw new ApiError(status, status === 0 ? 'network_error' : 'unknown_error', 'Request failed');
}

export interface ApiClientOptions extends Omit<ClientOptions, 'baseUrl'> {
  baseUrl: string;
  /** Called per request. Return the access token, or null when logged out. */
  getAccessToken?: () => string | null | Promise<string | null>;
  /** Language sent as Accept-Language so the API can localise messages. */
  getLanguage?: () => string | undefined;
}

export function createApiClient({ getAccessToken, getLanguage, ...options }: ApiClientOptions) {
  const client = createClient<paths>(options);

  const middleware: Middleware = {
    async onRequest({ request }) {
      const token = await getAccessToken?.();
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
      const language = getLanguage?.();
      if (language) request.headers.set('Accept-Language', language);
      return request;
    },
    // Nothing came back at all. `fetch` throws a bare TypeError for that; name it, so that a screen
    // can tell the person to check their connection.
    onError({ error }) {
      if (error instanceof ApiError || (error as { name?: string } | null)?.name === 'AbortError')
        return undefined;
      return new ApiError(0, 'network_error', 'The server could not be reached.');
    },
  };
  client.use(middleware);

  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;
