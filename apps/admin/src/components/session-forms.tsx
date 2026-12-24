'use client';

import { useActionState, useState } from 'react';
import { beginTwoFactorAction, confirmTwoFactorAction, loginAction } from '@/lib/actions/session';
import { Feedback, input, primary } from './form-parts';

export function LoginForm({ expired }: { expired: boolean }) {
  const [state, formAction, pending] = useActionState(loginAction, {});
  return (
    <form
      action={formAction}
      className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-border bg-surface p-8"
    >
      <h1 className="text-2xl font-extrabold">Sign in</h1>
      {expired ? (
        <p className="text-sm text-muted">Your session ended. Please sign in again.</p>
      ) : null}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Email
        <input name="email" type="email" autoComplete="username" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Authenticator code
        <input
          name="totp"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="6 digits (after two-factor is on)"
          className={input}
        />
      </label>
      <button type="submit" disabled={pending} className={`${primary} py-3`}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** Two-factor setup: generate a secret, add it to an authenticator app, confirm with a code. */
export function TwoFactorSetup() {
  const [secret, setSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(confirmTwoFactorAction, {});

  async function start() {
    setError(null);
    const result = await beginTwoFactorAction();
    if ('error' in result && result.error) setError(result.error);
    else if ('secret' in result && result.secret)
      setSecret({ secret: result.secret, otpauthUrl: result.otpauthUrl });
  }

  return (
    <div className="flex w-full max-w-md flex-col gap-4 rounded-3xl border border-border bg-surface p-8">
      <h1 className="text-2xl font-extrabold">Set up two-factor</h1>
      <p className="text-sm text-muted">
        Admin accounts require an authenticator app (Google Authenticator, 1Password, Authy...).
      </p>
      {!secret ? (
        <button type="button" onClick={start} className={primary}>
          Generate my secret
        </button>
      ) : (
        <>
          <p className="text-sm">
            Add this key to your authenticator app (account type: time-based):
          </p>
          <code className="break-all rounded-xl bg-surface-muted p-3 text-sm">{secret.secret}</code>
          <a href={secret.otpauthUrl} className="text-sm font-semibold text-primary">
            Open in an authenticator app on this device
          </a>
          <form action={formAction} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              6-digit code
              <input
                name="code"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
                className={input}
              />
            </label>
            <button type="submit" disabled={pending} className={primary}>
              {pending ? 'Checking…' : 'Confirm and continue'}
            </button>
            <Feedback state={state} />
          </form>
        </>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
