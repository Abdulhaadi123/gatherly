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
  REMOVED: 'bg-red-100 text-red-800',
  SOLD: 'bg-sky-100 text-sky-800',
  SCHEDULED: 'bg-amber-100 text-amber-800',
  SENDING: 'bg-sky-100 text-sky-800',
  SENT: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-surface-muted text-muted',
};

export function Badge({ value }: { value: string }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[value] ?? 'bg-surface-muted text-muted'}`}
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

/** Links that look like tabs: the page reads the chosen one from the address. `children` sit beside them. */
export function Tabs({
  items,
  children,
}: {
  items: ReadonlyArray<{ href: string; label: string; active: boolean }>;
  children?: ReactNode;
}) {
  return (
    <nav className="mb-5 flex flex-wrap items-center gap-2">
      {items.map(({ href, label, active }) => (
        <Link
          key={href}
          href={href}
          aria-current={active ? 'page' : undefined}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${active ? 'bg-primary text-white' : 'border border-border'}`}
        >
          {label}
        </Link>
      ))}
      {children}
    </nav>
  );
}

/** A search box that opens the page again with `q` in the address. */
export function SearchForm({
  action,
  placeholder,
  q,
  keep = {},
}: {
  action: string;
  placeholder: string;
  q?: string;
  /** Other filters that stay chosen. */
  keep?: Record<string, string | undefined>;
}) {
  return (
    <form action={action} className="ms-auto flex gap-2">
      {Object.entries(keep).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <input
        name="q"
        defaultValue={q}
        minLength={2}
        maxLength={60}
        placeholder={placeholder}
        aria-label={placeholder}
        className="rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
      />
      <button
        type="submit"
        className="rounded-full border border-border px-4 py-1.5 text-sm font-semibold"
      >
        Search
      </button>
    </form>
  );
}

/** The tabs of a page that shows one status at a time. */
export const statusTabs = <S extends string>(base: string, statuses: readonly S[], current: S) =>
  statuses.map((s) => ({
    href: `${base}?status=${s}`,
    label: s.replaceAll('_', ' ').toLowerCase(),
    active: s === current,
  }));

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

/** The small grey title above a block. */
export function Heading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{children}</h2>
  );
}

export const rupees = (minor: number) => `Rs ${(minor / 100).toLocaleString('en-PK')}`;

/** The team's own clock: pages are drawn on a server that may run on another one. */
const TIME_ZONE = process.env.TIME_ZONE ?? 'Asia/Karachi';

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  });
}

/**
 * Shown while a page's live data loads. Each route folder has its own `loading.tsx` that exports this:
 * a boundary shared by several routes is already open when moving between them, so it would not show.
 */
export function PageLoading() {
  return <div className="mx-auto max-w-4xl text-muted">Loading…</div>;
}
