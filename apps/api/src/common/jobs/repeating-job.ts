import { Inject, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { MetricsRegistry } from '../../infrastructure/metrics/registry.js';

/**
 * Work that comes back every so often, inside the API process. One run at a time per server; every
 * server runs it, so what is due must be claimed in the database (or with `cache.claim`), never
 * remembered here. When the server stops, the run in hand finishes its batch and the rest waits for
 * the next one.
 */
export abstract class RepeatingJob implements OnModuleInit, OnModuleDestroy {
  protected readonly logger = new Logger(this.constructor.name);
  /** True once the server is going down: stop after the batch in hand. */
  protected stopping = false;
  // On the property, so that a job's own constructor stays about its own work.
  @Inject(MetricsRegistry) private readonly metrics!: MetricsRegistry;
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<number> | null = null;

  protected abstract readonly everyMs: number;
  protected abstract enabled(): boolean;
  /** Does what is due and says how much that was. */
  protected abstract work(now: Date): Promise<number>;

  onModuleInit(): void {
    if (!this.enabled()) return;
    this.timer = setInterval(() => void this.run(), this.everyMs);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    this.stopping = true;
    await this.running;
  }

  /** Runs now, or joins the run that is going on. Never throws: what failed is still due. */
  run(now = new Date()): Promise<number> {
    this.running ??= this.work(now)
      .then((done) => {
        this.counted('ok');
        return done;
      })
      .catch((error: unknown) => {
        this.counted('failed');
        this.logger.error(`Run failed: ${String(error)}`);
        return 0;
      })
      .finally(() => (this.running = null));
    return this.running;
  }

  private counted(result: 'ok' | 'failed'): void {
    this.metrics.counter(
      'job_runs_total',
      'Runs of the repeating jobs',
    )({
      job: this.constructor.name,
      result,
    });
  }
}
