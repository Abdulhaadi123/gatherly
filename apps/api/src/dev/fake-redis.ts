/**
 * In-memory stand-in for the subset of ioredis the API uses, with a movable clock so tests can
 * "wait" for a cooldown or an expiry without sleeping.
 */
export class FakeRedis {
  status = 'ready';
  private readonly store = new Map<string, { value: string; expiresAt: number | null }>();
  private offsetMs = 0;

  advance(ms: number): void {
    this.offsetMs += ms;
  }

  flush(): void {
    this.store.clear();
  }

  private now(): number {
    return Date.now() + this.offsetMs;
  }

  private entry(key: string) {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt !== null && entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry;
  }

  async get(key: string): Promise<string | null> {
    return this.entry(key)?.value ?? null;
  }

  async mget(...keys: string[]): Promise<Array<string | null>> {
    return keys.map((key) => this.entry(key)?.value ?? null);
  }

  /** Supports `set(key, value)`, `set(key, value, 'EX', seconds)` and `... 'NX'`. */
  async set(key: string, value: string, ...flags: Array<string | number>): Promise<'OK' | null> {
    const nx = flags.includes('NX');
    const exIndex = flags.indexOf('EX');
    if (nx && this.entry(key)) return null;
    const seconds = exIndex >= 0 ? Number(flags[exIndex + 1]) : null;
    this.store.set(key, {
      value,
      expiresAt: seconds === null ? null : this.now() + seconds * 1000,
    });
    return 'OK';
  }

  async del(...keys: string[]): Promise<number> {
    return keys.filter((key) => this.store.delete(key)).length;
  }

  async exists(...keys: string[]): Promise<number> {
    return keys.filter((key) => this.entry(key)).length;
  }

  async incr(key: string): Promise<number> {
    const current = this.entry(key);
    const next = Number(current?.value ?? 0) + 1;
    this.store.set(key, { value: String(next), expiresAt: current?.expiresAt ?? null });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const entry = this.entry(key);
    if (!entry) return 0;
    entry.expiresAt = this.now() + seconds * 1000;
    return 1;
  }

  async ping(): Promise<string> {
    return 'PONG';
  }

  async quit(): Promise<'OK'> {
    return 'OK';
  }

  disconnect(): void {}
}
