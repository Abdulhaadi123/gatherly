import { DailyChart } from '@/components/daily-chart';
import { Card, Heading, dateTime } from '@/components/ui';
import { call } from '@/lib/api';

const ACTIVE = [
  { key: 'members', label: 'Members' },
  { key: 'activeToday', label: 'Active in 24 hours' },
  { key: 'activeWeek', label: 'Active in 7 days' },
  { key: 'activeMonth', label: 'Active in 30 days' },
] as const;
const DAILY = [
  { key: 'signUps', label: 'New accounts' },
  { key: 'posts', label: 'Posts' },
  { key: 'plans', label: 'Plans' },
  { key: 'seats', label: 'Event seats confirmed' },
] as const;

const number = (value: number) => value.toLocaleString('en-GB');

/** How the community is doing: who is active, and the last 30 days. */
export async function Metrics() {
  const metrics = await call((api) => api.GET('/v1/admin/metrics'));
  const biggest = Math.max(1, ...metrics.cities.map((city) => city.members));

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Heading>The community</Heading>
        <p className="text-xs text-muted">Counted {dateTime(metrics.countedAt)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {ACTIVE.map(({ key, label }) => (
          <div key={key}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-3xl font-extrabold">{number(metrics[key])}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        {DAILY.map(({ key, label }) => (
          <DailyChart
            key={key}
            title={label}
            points={metrics.days.map((d) => ({ day: d.day, value: d[key] }))}
          />
        ))}
      </div>

      {metrics.cities.length > 0 ? (
        <div className="mt-8">
          <p className="mb-3 text-sm text-muted">Members by city</p>
          <ul className="flex flex-col gap-2 text-sm">
            {metrics.cities.map((city) => (
              <li key={city.name} className="flex items-center gap-3">
                <span className="w-28 shrink-0 truncate">{city.name}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className="h-3 shrink-0 rounded-e bg-primary"
                    // The number needs room beside the longest bar.
                    style={{ width: `calc((100% - 5rem) * ${city.members / biggest})` }}
                  />
                  <span>{number(city.members)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <details className="mt-8 text-sm">
        <summary className="cursor-pointer font-semibold">Every day as a table</summary>
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="w-full">
            <thead className="text-xs text-muted">
              <tr>
                {['Day (UTC)', ...DAILY.map((d) => d.label)].map((h) => (
                  <th key={h} className="py-1 pe-4 text-start font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.days.toReversed().map((d) => (
                <tr key={d.day} className="border-t border-border tabular-nums">
                  <td className="py-1 pe-4">{d.day}</td>
                  {DAILY.map(({ key }) => (
                    <td key={key} className="py-1 pe-4">
                      {number(d[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
