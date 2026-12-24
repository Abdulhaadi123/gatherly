import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Global, Module } from '@nestjs/common';
import { MetricsController } from './metrics.controller.js';
import { MetricsRegistry } from './registry.js';

/** What every Node process should be watched for: a full memory and a blocked event loop. */
function processRegistry(): MetricsRegistry {
  const registry = new MetricsRegistry();
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  registry.gauge('process_resident_memory_bytes', 'Memory the process uses', () =>
    process.memoryUsage.rss(),
  );
  registry.gauge('process_heap_used_bytes', 'Memory JavaScript objects use', () =>
    Math.round(process.memoryUsage().heapUsed),
  );
  registry.gauge('process_cpu_seconds', 'Processor time used since the start', () => {
    const { user, system } = process.cpuUsage();
    return (user + system) / 1e6;
  });
  registry.gauge('process_uptime_seconds', 'Since the last start', () => process.uptime());
  registry.gauge(
    'process_event_loop_delay_p99_seconds',
    'How late work starts, since the last reading',
    () => {
      const seconds = delay.percentile(99) / 1e9;
      delay.reset();
      return seconds;
    },
  );
  return registry;
}

@Global()
@Module({
  controllers: [MetricsController],
  providers: [{ provide: MetricsRegistry, useFactory: processRegistry }],
  exports: [MetricsRegistry],
})
export class MetricsModule {}
