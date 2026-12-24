'use client';

/**
 * A page whose data could not be loaded: the API is down, or this role may not see it. The details
 * are in the server log; in production Next.js does not send them to the browser.
 */
export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-xl rounded-3xl border border-border bg-surface p-8">
      <h1 className="text-xl font-extrabold">This page could not be loaded</h1>
      <p className="mt-2 text-sm text-muted">
        The server did not answer, or your role does not include this page. Try again, and tell an
        administrator if it keeps happening.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-white"
      >
        Try again
      </button>
    </div>
  );
}
