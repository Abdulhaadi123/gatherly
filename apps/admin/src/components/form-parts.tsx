import type { FormState } from '@/lib/form';

/** The parts every form of the panel is made of. */
export type Action = (prev: FormState, data: FormData) => Promise<FormState>;

export const input = 'rounded-xl border border-border bg-background px-3 py-2 text-sm';
const button = 'rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';
export const primary = `${button} bg-primary`;
export const danger = `${button} bg-danger`;

export function Feedback({ state }: { state: FormState }) {
  return (
    <>
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state.done ? (
        <p role="status" className="text-sm text-success">
          {state.done}
        </p>
      ) : null}
    </>
  );
}
