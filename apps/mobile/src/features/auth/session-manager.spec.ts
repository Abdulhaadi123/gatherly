import { ApiError } from '@gatherly/api-client';
import { describe, expect, it, vi } from 'vitest';
import { SessionManager, type StoredSession, type TokenStorage } from './session-manager';

function memoryStorage(
  initial: StoredSession | null = null,
): TokenStorage & { value: StoredSession | null } {
  const box = { value: initial };
  return {
    get value() {
      return box.value;
    },
    load: async () => box.value,
    save: async (s) => {
      box.value = s;
    },
    clear: async () => {
      box.value = null;
    },
  };
}

const pair = (n: number, expiresIn = 900) => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  expiresIn,
});
const user = {
  id: 'u1',
  displayName: 'A',
  email: 'a@x.com',
  status: 'ACTIVE',
  emailVerified: true,
  onboardingCompleted: true,
  language: 'en',
};

function setup(
  options: {
    stored?: StoredSession | null;
    refresh?: (t: string) => Promise<ReturnType<typeof pair>>;
  } = {},
) {
  let clock = 1_000_000;
  const storage = memoryStorage(options.stored ?? null);
  const refreshRequest = vi.fn(options.refresh ?? (async () => pair(2)));
  const manager = new SessionManager({ storage, refreshRequest, now: () => clock });
  return { manager, storage, refreshRequest, advance: (ms: number) => (clock += ms) };
}

describe('bootstrap', () => {
  it('starts loading, then signed out when nothing is stored', async () => {
    const { manager } = setup();
    expect(manager.getState().status).toBe('loading');
    await manager.bootstrap();
    expect(manager.getState()).toEqual({ status: 'signed_out', user: null });
  });

  it('restores a stored sign-in', async () => {
    const { manager } = setup({
      stored: { accessToken: 'a', refreshToken: 'r', accessExpiresAt: 9_999_999 },
    });
    await manager.bootstrap();
    expect(manager.getState().status).toBe('signed_in');
  });

  it('knows who it was, so the app opens without waiting for the server', async () => {
    const first = setup();
    await first.manager.signIn(pair(1), user);
    const next = setup({ stored: first.storage.value });
    await next.manager.bootstrap();
    expect(next.manager.getState()).toEqual({ status: 'signed_in', user });
    // Still so after the token was renewed.
    await next.manager.refresh();
    expect(next.storage.value).toMatchObject({ refreshToken: 'refresh-2', user });
  });

  it('treats unreadable storage as signed out instead of crashing', async () => {
    const storage = {
      load: async () => Promise.reject(new Error('keychain locked')),
      save: async () => {},
      clear: async () => {},
    };
    const manager = new SessionManager({ storage, refreshRequest: async () => pair(1) });
    await manager.bootstrap();
    expect(manager.getState().status).toBe('signed_out');
  });
});

describe('signIn / signOut', () => {
  it('stores tokens, publishes the state, and clears everything on sign out', async () => {
    const { manager, storage } = setup();
    const seen: string[] = [];
    manager.subscribe(() => seen.push(manager.getState().status));

    await manager.signIn(pair(1), user);
    expect(manager.getState()).toEqual({ status: 'signed_in', user });
    expect(storage.value?.refreshToken).toBe('refresh-1');

    await manager.signOut();
    expect(manager.getState()).toEqual({ status: 'signed_out', user: null });
    expect(storage.value).toBeNull();
    expect(await manager.getAccessToken()).toBeNull();
    expect(seen).toEqual(['signed_in', 'signed_out']);
  });
});

describe('updateUser', () => {
  it('keeps what is new for the next start, and is silent when nothing is', async () => {
    const { manager, storage } = setup();
    await manager.signIn(pair(1), user);
    const listener = vi.fn();
    manager.subscribe(listener);

    manager.updateUser({ ...user });
    expect(listener).not.toHaveBeenCalled();

    manager.updateUser({ ...user, status: 'BANNED' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.value).toMatchObject({ refreshToken: 'refresh-1', user: { status: 'BANNED' } });
  });

  it('does not bring somebody back who signed out meanwhile', async () => {
    const { manager, storage } = setup();
    await manager.signIn(pair(1), user);
    await manager.signOut();
    manager.updateUser(user);
    expect(manager.getState().user).toBeNull();
    expect(storage.value).toBeNull();
  });
});

describe('getAccessToken', () => {
  it('returns the stored token while it is fresh, without calling the server', async () => {
    const { manager, refreshRequest } = setup();
    await manager.signIn(pair(1), user);
    expect(await manager.getAccessToken()).toBe('access-1');
    expect(refreshRequest).not.toHaveBeenCalled();
  });

  it('refreshes early, before the token actually expires', async () => {
    const { manager, refreshRequest, advance } = setup();
    await manager.signIn(pair(1, 900), user);
    advance(880_000); // 20 s left: inside the 30 s margin
    expect(await manager.getAccessToken()).toBe('access-2');
    expect(refreshRequest).toHaveBeenCalledWith('refresh-1');
  });

  it('shares one refresh between many simultaneous callers', async () => {
    const { manager, refreshRequest, advance } = setup();
    await manager.signIn(pair(1, 900), user);
    advance(900_000);
    const tokens = await Promise.all([
      manager.getAccessToken(),
      manager.getAccessToken(),
      manager.getAccessToken(),
    ]);
    expect(tokens).toEqual(['access-2', 'access-2', 'access-2']);
    expect(refreshRequest).toHaveBeenCalledTimes(1);
  });

  it('signs this phone out when the server refuses the refresh token', async () => {
    const { manager, storage, advance } = setup({
      refresh: async () => {
        throw new ApiError(401, 'invalid_refresh_token', 'Please sign in again.');
      },
    });
    await manager.signIn(pair(1, 900), user);
    advance(900_000);
    expect(await manager.getAccessToken()).toBeNull();
    expect(manager.getState().status).toBe('signed_out');
    expect(storage.value).toBeNull();
  });

  it.each([
    ['the network is down', 0],
    ['too many phones behind one address asked at once', 429],
    ['the server is in trouble', 503],
  ])('stays signed in when the refresh fails only because %s', async (_why, status) => {
    const { manager, advance } = setup({
      refresh: async () => {
        throw new ApiError(status, 'any', 'Request failed');
      },
    });
    await manager.signIn(pair(1, 900), user);
    advance(900_000);
    await expect(manager.getAccessToken()).rejects.toThrow();
    expect(manager.getState().status).toBe('signed_in');
  });

  it('keeps the rotated refresh token', async () => {
    const { manager, storage } = setup();
    await manager.signIn(pair(1, 900), user);
    await manager.refresh();
    expect(storage.value?.refreshToken).toBe('refresh-2');
  });
});
