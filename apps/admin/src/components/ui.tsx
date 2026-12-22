import Link from 'next/link';
import type { ReactNode } from 'react';

const TONES: Record<string, string> = {
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  SUSPENDED: 'bg-orange-100 text-orange-800',
  BANNED: 'bg-red-100 text-red-800',
  DEACTIVATED: 'bg-surface-muted text-muted',
  DELETED: 'bg-surface-muted text-muted',
  OPEN: 'bg-amber-100 text-amber-800',
  REVIEWING: 'bg-sky-100 text-sky-800',
  ACTIONED: 'bg-emerald-100 text-emerald-800',
  DISMISSED: 'bg-surface-muted text-muted',
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-red-100 text-red-800',
};

export function Badge({ value }: { value: string }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[value] ?? 'bg-surface-muted text-muted'}`}
    >
      {value.replaceAll('_', ' ').toLowerCase()}
    </span>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      {children}
    </header>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-border bg-surface p-5 ${className}`}>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-3xl border border-dashed border-border p-10 text-center text-muted">
      {children}
    </p>
  );
}

/** "Older" link for cursor paging: the API returns an opaque cursor, the page keeps the other filters. */
export function NextPage({ href, show }: { href: string; show: boolean }) {
  return show ? (
    <div className="mt-6 flex justify-center">
      <Link
        href={href}
        className="rounded-full border border-border px-5 py-2 text-sm font-semibold hover:bg-surface-muted"
      >
        Load more
      </Link>
    </div>
  ) : null;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Shown while a page's live data loads. Each route folder has its own `loading.tsx` that exports this:
 * a boundary shared by several routes is already open when moving between them, so it would not show.
 */
export function PageLoading() {
  return <div className="mx-auto max-w-4xl text-muted">Loading…</div>;
}
