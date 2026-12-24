/**
 * Runs something at once, and then at most every so often: of what comes in between only the last
 * counts. For work that a busy moment would otherwise ask for again and again.
 */
export class Paced<T> {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private last = -Infinity;
  private waiting: { value: T } | null = null;

  constructor(private readonly run: (value: T) => void) {}

  push(value: T, everyMs: number): void {
    const wait = this.last + everyMs - Date.now();
    if (!this.timer && wait <= 0) return this.now(value);
    this.waiting = { value };
    this.timer ??= setTimeout(() => this.flush(), Math.max(0, wait));
  }

  /** Whatever is still waiting, now. */
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const { waiting } = this;
    this.waiting = null;
    if (waiting) this.now(waiting.value);
  }

  private now(value: T): void {
    this.last = Date.now();
    this.run(value);
  }
}
