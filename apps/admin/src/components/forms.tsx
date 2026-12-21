'use client';

import { useActionState, useState } from 'react';
import {
  beginTwoFactorAction,
  confirmTwoFactorAction,
  loginAction,
  type FormState,
} from '@/lib/actions';

const input = 'rounded-xl border border-border bg-background px-3 py-2 text-sm';
const primary =
  'rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';

function Feedback({ state }: { state: FormState }) {
  return (
    <>
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state.done ? <p className="text-sm text-success">{state.done}</p> : null}
    </>
  );
}

type Action = (prev: FormState, data: FormData) => Promise<FormState>;

/** Approve a circle, with the choice of letting people in at once or only after the owner agrees. */
export function ApproveCircleForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="requiresApproval" />
        People must ask to join (the owner decides)
      </label>
      <button type="submit" disabled={pending} className={primary}>
        {pending ? 'Working…' : 'Approve and publish'}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** One button with an optional reason box. Used for approve / ban / suspend / reject ... */
export function ReasonForm({
  action,
  label,
  placeholder = 'Reason',
  needsReason = true,
  danger = false,
}: {
  action: Action;
  label: string;
  placeholder?: string;
  needsReason?: boolean;
  danger?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      {needsReason || placeholder !== 'Reason' ? (
        <textarea
          name="reason"
          placeholder={placeholder}
          required={needsReason}
          minLength={needsReason ? 3 : undefined}
          maxLength={500}
          rows={2}
          className={input}
          aria-label={placeholder}
        />
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className={
          danger
            ? 'rounded-full bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'
            : primary
        }
      >
        {pending ? 'Working…' : label}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** Report resolution with an optional note. */
export function ResolutionForm({
  action,
  label,
  danger = false,
}: {
  action: Action;
  label: string;
  danger?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input
        name="resolution"
        placeholder="Note (optional)"
        maxLength={500}
        className={`${input} min-w-48 flex-1`}
        aria-label="Note"
      />
      <button
        type="submit"
        disabled={pending}
        className={
          danger ? 'rounded-full border border-border px-4 py-2 text-sm font-semibold' : primary
        }
      >
        {pending ? '…' : label}
      </button>
      <Feedback state={state} />
    </form>
  );
}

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

/** A single button for a decision that needs no words. Asks first: it moves money. */
export function ConfirmForm({
  action,
  label,
  confirm,
  danger = false,
}: {
  action: Action;
  label: string;
  confirm: string;
  danger?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        if (!window.confirm(confirm)) event.preventDefault();
      }}
    >
      <button
        type="submit"
        disabled={pending}
        className={danger ? `${primary} !bg-danger` : primary}
      >
        {pending ? 'Working…' : label}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** One required line of text and a button: a transfer's reference, or the payment details. */
export function TextActionForm({
  action,
  name,
  label,
  placeholder,
  multiline = false,
}: {
  action: Action;
  name: string;
  label: string;
  placeholder: string;
  multiline?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      {multiline ? (
        <textarea
          name={name}
          rows={4}
          maxLength={1000}
          className={input}
          placeholder={placeholder}
        />
      ) : (
        <input name={name} required maxLength={60} className={input} placeholder={placeholder} />
      )}
      <button type="submit" disabled={pending} className={primary}>
        {pending ? 'Working…' : label}
      </button>
      <Feedback state={state} />
    </form>
  );
}
