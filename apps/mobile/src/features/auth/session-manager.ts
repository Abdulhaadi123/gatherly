import { ApiError } from '@gatherly/api-client';

export type SignedInUser = {
  id: string;
  displayName: string;
  email: string;
  status: string;
  emailVerified: boolean;
  /** The sign-up steps are done and the profile was sent for review. */
  onboardingCompleted: boolean;
  language: string;
};

export type SessionStatus = 'loading' | 'signed_out' | 'signed_in';
export interface SessionState {
  status: SessionStatus;
  /** Known from sign-in on, also after a restart; refreshed from /me every time. */
  user: SignedInUser | null;
}

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  accessExpiresAt: number;
  /** Who it was last time: the app opens at once, also without a connection, and /me corrects it. */
  user?: SignedInUser | null;
}

export interface TokenStorage {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

interface Deps {
  storage: TokenStorage;
  /** Calls POST /v1/auth/refresh. Must not itself need a token. */
  refreshRequest: (
    refreshToken: string,
  ) => Promise<{ accessToken: string; refreshToken: string; expiresIn: number }>;
  now?: () => number;
}

/** Refresh a little early so a request never leaves with a token that expires on the way. */
const REFRESH_MARGIN_MS = 30_000;

/** Answers that mean this token is no good. "Too many requests" is not one: many phones can share one address. */
const REFUSED = new Set([400, 401, 403]);

const sameUser = (a: SignedInUser | null, b: SignedInUser) =>
  a !== null && (Object.keys(b) as (keyof SignedInUser)[]).every((key) => a[key] === b[key]);

/**
 * Owns the sign-in state: tokens (kept in the phone's secure storage), silent refresh, sign-out.
 * No React Native imports, so the whole behaviour is unit-tested.
 */
export class SessionManager {
  private state: SessionState = { status: 'loading', user: null };
  private session: StoredSession | null = null;
  private refreshing: Promise<StoredSession | null> | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
  }

  getState = (): SessionState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Called once at app start: restores a previous sign-in if there is one. */
  async bootstrap(): Promise<void> {
    this.session = await this.deps.storage.load().catch(() => null);
    this.setState({
      status: this.session ? 'signed_in' : 'signed_out',
      user: this.session?.user ?? null,
    });
  }

  async signIn(
    tokens: { accessToken: string; refreshToken: string; expiresIn: number },
    user: SignedInUser | null,
  ): Promise<void> {
    this.session = this.toStored(tokens, user);
    await this.deps.storage.save(this.session);
    this.setState({ status: 'signed_in', user });
  }

  updateUser(user: SignedInUser): void {
    if (this.state.status !== 'signed_in' || !this.session) return;
    // /me is asked often and seldom says anything new: no writing and no drawing for nothing.
    if (sameUser(this.state.user, user)) return;
    this.session = { ...this.session, user };
    // Only for the next start, so a phone that cannot write now is no problem.
    void this.deps.storage.save(this.session).catch(() => undefined);
    this.setState({ ...this.state, user });
  }

  async signOut(): Promise<void> {
    this.session = null;
    this.refreshing = null;
    await this.deps.storage.clear().catch(() => undefined);
    this.setState({ status: 'signed_out', user: null });
  }

  /** A token that is valid right now, refreshing first when it is about to expire. Null when signed out. */
  async getAccessToken(): Promise<string | null> {
    if (!this.session) return null;
    if (this.session.accessExpiresAt - this.now() > REFRESH_MARGIN_MS)
      return this.session.accessToken;
    return (await this.refresh())?.accessToken ?? null;
  }

  /** Forces a refresh (used after the server says "token_expired"). */
  async refresh(): Promise<StoredSession | null> {
    // One refresh at a time: ten requests that find an expired token share a single call.
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<StoredSession | null> {
    const current = this.session;
    if (!current) return null;
    try {
      const tokens = await this.deps.refreshRequest(current.refreshToken);
      this.session = this.toStored(tokens, this.state.user);
      await this.deps.storage.save(this.session);
      return this.session;
    } catch (error) {
      // The server refused the token (signed out elsewhere, banned...): this phone is signed out too.
      if (error instanceof ApiError && REFUSED.has(error.status)) {
        await this.signOut();
        return null;
      }
      throw error; // offline, too busy or server trouble: stay signed in and try again later
    }
  }

  private toStored(
    tokens: { accessToken: string; refreshToken: string; expiresIn: number },
    user: SignedInUser | null,
  ): StoredSession {
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: this.now() + tokens.expiresIn * 1000,
      user,
    };
  }

  private setState(next: SessionState): void {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}
