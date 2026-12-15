import { createApiClient } from '@gatherly/api-client';

/**
 * Server-side API client. API_URL is a private server variable (it never
 * reaches the browser). Responses are never cached: admins must see live data.
 */
export const api = createApiClient({
  baseUrl: process.env.API_URL ?? 'http://localhost:3000',
  fetch: (request: Request) => fetch(request, { cache: 'no-store' }),
});
