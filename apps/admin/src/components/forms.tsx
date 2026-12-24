'use client';

import { type ReactNode, startTransition, useActionState, useEffect, useRef } from 'react';
import { type Action, Feedback, danger as dangerButton, input, primary } from './form-parts';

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

/** A choice from a short list, with an optional reason box, then one button. */
export function ChoiceForm({
  action,
  label,
  name,
  choiceLabel,
  choices,
  initial,
  reason,
}: {
  action: Action;
  label: string;
  name: string;
  choiceLabel: string;
  choices: ReadonlyArray<{ value: number; label: string }>;
  initial?: number;
  /** Placeholder of the reason box; no box without it. */
  reason?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <select name={name} defaultValue={initial} className={input} aria-label={choiceLabel}>
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      {reason ? (
        <textarea
          name="reason"
          placeholder={reason}
          required
          minLength={3}
          maxLength={500}
          rows={2}
          className={input}
          aria-label={reason}
        />
      ) : null}
      <button type="submit" disabled={pending} className={primary}>
        {pending ? 'Working…' : label}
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
      <button type="submit" disabled={pending} className={danger ? dangerButton : primary}>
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
      <button type="submit" disabled={pending} className={danger ? dangerButton : primary}>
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

/** Give someone a Meet plan or a profile boost, saying why. */
export function GrantForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input
        name="email"
        type="email"
        required
        placeholder="Their email"
        className={input}
        aria-label="Their email"
      />
      <select name="grant" className={input} aria-label="What to give" defaultValue="monthly">
        <option value="weekly">Meet Plus for 7 days</option>
        <option value="monthly">Meet Plus for 30 days</option>
        <option value="premium">Meet Premium for 30 days</option>
        <option value="boost">Profile boost for 12 hours, starting now</option>
      </select>
      <textarea
        name="reason"
        required
        minLength={3}
        maxLength={300}
        rows={2}
        placeholder="Why? (kept in the audit log)"
        className={input}
        aria-label="Why?"
      />
      <button type="submit" disabled={pending} className={primary}>
        {pending ? 'Working…' : 'Give'}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/**
 * A form whose fields come from the page. What was typed stays when the server says no, and is
 * cleared once it worked. Times are typed in the admin's own clock and sent as exact moments.
 */
export function ActionForm({
  action,
  label,
  confirm,
  id,
  keep = false,
  danger = false,
  children,
}: {
  action: Action;
  label: string;
  /** A question to answer first, for what cannot be taken back. */
  confirm?: string;
  id?: string;
  /** Leave the fields filled in after it worked: the form edits something that stays. */
  keep?: boolean;
  danger?: boolean;
  children?: ReactNode;
}) {
  const [state, send, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done && !keep) form.current?.reset();
  }, [state, keep]);

  return (
    <form
      ref={form}
      id={id}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(event.currentTarget);
        for (const field of event.currentTarget.elements)
          if (field instanceof HTMLInputElement && field.type === 'datetime-local' && field.value)
            data.set(field.name, new Date(field.value).toISOString());
        startTransition(() => send(data));
      }}
    >
      {children}
      <button
        type="submit"
        disabled={pending}
        className={`${danger ? dangerButton : primary} self-start`}
      >
        {pending ? 'Working…' : label}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** Ticks every box of a form at once. */
export function SelectAll({ form, name }: { form: string; name: string }) {
  return (
    <input
      type="checkbox"
      aria-label="Select everyone on this page"
      onChange={(event) => {
        const boxes = document.querySelectorAll<HTMLInputElement>(
          `input[form="${form}"][name="${name}"]:not(:disabled)`,
        );
        for (const box of boxes) box.checked = event.target.checked;
      }}
    />
  );
}
