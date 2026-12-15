import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ApiStatus } from '@/components/api-status';
import { ADMIN_SECTIONS } from '@/lib/nav';

export const metadata: Metadata = { title: 'Overview' };

export default function OverviewPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header>
        <h1 className="text-3xl font-extrabold">Overview</h1>
        <p className="mt-1 text-muted">Operations console for Gatherly.</p>
      </header>

      <section className="rounded-3xl border border-border bg-surface p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">
          API connection
        </h2>
        <Suspense fallback={<p className="text-sm text-muted">Checking…</p>}>
          <ApiStatus />
        </Suspense>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Modules</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {ADMIN_SECTIONS.map((s) => (
            <li key={s.slug} className="rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{s.label}</span>
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary">
                  Phase {s.phase}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{s.summary}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
