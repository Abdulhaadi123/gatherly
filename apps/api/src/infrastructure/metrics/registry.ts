/** Seconds. Tight around the half second the app promises for a request. */
const BUCKETS = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] as const;

type Labels = Record<string, string | number>;
interface Timing {
  /** How many fell into each bucket (not added up); the last one is "slower than all of them". */
  counts: number[];
  sum: number;
}

const escape = (value: string | number) =>
  String(value).replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
const written = (labels: Labels) =>
  Object.entries(labels)
    .map(([name, value]) => `${name}="${escape(value)}"`)
    .join(',');
const series = (name: string, labels: string, value: number) =>
  `${name}${labels ? `{${labels}}` : ''} ${value}`;

/**
 * Numbers about this process in the text format every monitoring system reads (Prometheus, Grafana,
 * CloudWatch). Labels must come from short, fixed lists: every new value is kept until the restart.
 */
export class MetricsRegistry {
  private readonly timings = new Map<string, { help: string; rows: Map<string, Timing> }>();
  private readonly counters = new Map<string, { help: string; rows: Map<string, number> }>();
  private readonly gauges = new Map<string, { help: string; read: () => number }>();

  /** Asking for a name again gives the same numbers, here and in `counter`. */
  timing(name: string, help: string): (labels: Labels, seconds: number) => void {
    const rows = this.timings.get(name)?.rows ?? new Map<string, Timing>();
    this.timings.set(name, { help, rows });
    return (labels, seconds) => {
      const key = written(labels);
      let row = rows.get(key);
      if (!row) rows.set(key, (row = { counts: Array(BUCKETS.length + 1).fill(0), sum: 0 }));
      const slot = BUCKETS.findIndex((limit) => seconds <= limit);
      row.counts[slot === -1 ? BUCKETS.length : slot]! += 1;
      row.sum += seconds;
    };
  }

  counter(name: string, help: string): (labels: Labels, by?: number) => void {
    const rows = this.counters.get(name)?.rows ?? new Map<string, number>();
    this.counters.set(name, { help, rows });
    return (labels, by = 1) => {
      const key = written(labels);
      rows.set(key, (rows.get(key) ?? 0) + by);
    };
  }

  /** Read at the moment somebody asks. */
  gauge(name: string, help: string, read: () => number): void {
    this.gauges.set(name, { help, read });
  }

  text(): string {
    const lines: string[] = [];
    const head = (name: string, help: string, type: string) =>
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`);

    for (const [name, { help, read }] of this.gauges) {
      head(name, help, 'gauge');
      lines.push(series(name, '', read()));
    }
    for (const [name, { help, rows }] of this.counters) {
      head(name, help, 'counter');
      for (const [labels, value] of rows) lines.push(series(name, labels, value));
    }
    for (const [name, { help, rows }] of this.timings) {
      head(name, help, 'histogram');
      for (const [labels, { counts, sum }] of rows) {
        const and = labels ? `${labels},` : '';
        let upTo = 0;
        for (const [i, limit] of [...BUCKETS, '+Inf'].entries()) {
          upTo += counts[i]!;
          lines.push(series(`${name}_bucket`, `${and}le="${limit}"`, upTo));
        }
        lines.push(series(`${name}_sum`, labels, sum), series(`${name}_count`, labels, upTo));
      }
    }
    return `${lines.join('\n')}\n`;
  }
}
