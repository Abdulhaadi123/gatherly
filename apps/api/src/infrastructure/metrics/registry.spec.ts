import { describe, expect, it } from 'vitest';
import { MetricsRegistry } from './registry.js';

describe('MetricsRegistry', () => {
  it('writes counters, gauges and added-up buckets in the Prometheus text format', () => {
    const registry = new MetricsRegistry();
    registry.gauge('app_sockets', 'Open connections', () => 3);
    const failed = registry.counter('app_jobs_failed_total', 'Runs that failed');
    failed({ job: 'digest' });
    failed({ job: 'digest' }, 2);
    const took = registry.timing('app_request_seconds', 'How long requests take');
    took({ route: '/v1/a"b', status: 200 }, 0.02);
    took({ route: '/v1/a"b', status: 200 }, 0.3);
    took({ route: '/v1/a"b', status: 200 }, 60);

    const text = registry.text();
    expect(text).toContain('# TYPE app_sockets gauge\napp_sockets 3\n');
    expect(text).toContain('app_jobs_failed_total{job="digest"} 3\n');
    const labels = String.raw`route="/v1/a\"b",status="200"`;
    expect(text).toContain(`app_request_seconds_bucket{${labels},le="0.01"} 0\n`);
    expect(text).toContain(`app_request_seconds_bucket{${labels},le="0.025"} 1\n`);
    expect(text).toContain(`app_request_seconds_bucket{${labels},le="0.5"} 2\n`);
    expect(text).toContain(`app_request_seconds_bucket{${labels},le="+Inf"} 3\n`);
    expect(text).toContain(`app_request_seconds_count{${labels}} 3\n`);
    expect(text).toMatch(/app_request_seconds_sum\{.*\} 60\.32/);
    expect(text.endsWith('\n')).toBe(true);
  });
});
