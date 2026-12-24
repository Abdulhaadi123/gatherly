import 'server-only';
import { ApiError, createApiClient, unwrap } from '@gatherly/api-client';
import { io } from 'next/cache';
import { redirect } from 'next/navigation';
import { readToken } from './session';

const baseUrl = process.env.API_URL ?? 'http://localhost:3000';
// Responses are never cached: admins must see live data.
const noStore = (request: Request) => fetch(request, { cache: 'no-store' });

/** Calls that need no sign-in (the login itself, and the connection check on the overview). */
export const publicApi = createApiClient({ baseUrl, fetch: noStore });

/** A client that sends the admin's token. Sends the person to the login page when there is none. */
export async function authedApi() {
  // The API client numbers its requests with Math.random(): say this is request-time work first,
  // or Next.js reports it as an unstable value while prerendering.
  await io();
  const token = await readToken();
  if (!token) redirect('/login');
  return createApiClient({ baseUrl, getAccessToken: () => token, fetch: noStore });
}

type Api = Awaited<ReturnType<typeof authedApi>>;

/**
 * Runs one API call for the signed-in admin and returns its data.
 * An expired or missing session goes to /login; a half-finished two-factor setup goes to /setup-2fa.
 * Anything else is thrown for the page's error boundary.
 */
export async function call<T>(
  run: (api: Api) => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const api = await authedApi();
  try {
    return unwrap(await run(api));
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect('/login?expired=1');
      if (error.code === 'two_factor_required') redirect('/setup-2fa');
    }
    throw error;
  }
}

/** The API's words, with what is wrong in which field when it checked a form. */
function wordsOf(error: ApiError): string {
  const details = Array.isArray(error.details) ? (error.details as unknown[]) : [];
  const fields = details.flatMap((d) => {
    const { path, message } = (d ?? {}) as { path?: unknown; message?: unknown };
    return typeof message === 'string' ? [path ? `${String(path)}: ${message}` : message] : [];
  });
  return [error.message, ...fields].join(' ');
}

/** Like `call`, but returns the error message instead of throwing (for actions that show feedback). */
export async function attempt<T>(
  run: (api: Api) => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    return { ok: true, data: await call(run) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: wordsOf(error) };
    // Redirects (and anything unexpected) must keep propagating.
    throw error;
  }
}
