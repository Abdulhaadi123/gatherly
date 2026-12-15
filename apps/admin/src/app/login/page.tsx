import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Sign in' };

/** Phase 0: layout only. Real authentication (email + password + 2FA) lands in Phase 1. */
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-border bg-surface p-8">
        <h1 className="text-2xl font-extrabold">Sign in</h1>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Email
          <input
            type="email"
            autoComplete="username"
            disabled
            className="rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Password
          <input
            type="password"
            autoComplete="current-password"
            disabled
            className="rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled
          className="rounded-full bg-primary px-4 py-3 font-semibold text-white opacity-60"
        >
          Sign in
        </button>
        <p className="text-xs text-muted">Sign-in is switched on in Phase 1.</p>
      </form>
    </main>
  );
}
