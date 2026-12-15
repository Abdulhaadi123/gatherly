import 'server-only';
import { cookies } from 'next/headers';

const NAME = 'gatherly_admin';

/**
 * The admin token lives in an httpOnly cookie: page scripts can never read it, so an XSS bug cannot
 * steal an admin session. SameSite=Strict stops other sites from making requests with it.
 */
export async function readToken(): Promise<string | null> {
  return (await cookies()).get(NAME)?.value ?? null;
}

export async function saveToken(token: string, maxAgeSeconds: number): Promise<void> {
  (await cookies()).set(NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  });
}

export async function clearToken(): Promise<void> {
  (await cookies()).delete(NAME);
}
