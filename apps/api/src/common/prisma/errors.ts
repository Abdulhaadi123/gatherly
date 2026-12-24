/** Prisma reports database errors with a stable `code`. These helpers avoid importing its error classes everywhere. */
export function prismaErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

/** A unique index rejected the row (duplicate email, duplicate connection ...). */
export const isUniqueViolation = (error: unknown): boolean => prismaErrorCode(error) === 'P2002';

/** Not reachable, no answer in time, connection lost, no free connection for a query. */
const BUSY = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);
/** One code for everything about transactions; the rest of it would be a mistake of ours. */
const TRANSACTION_WAITED = /unable to start a transaction|expired transaction/i;
/** The pool's own error carries no code. */
const POOL_WAITED = 'timeout exceeded when trying to connect';

/** Nothing is wrong with the request: the database has no room for it now. Trying again helps. */
export function isDatabaseBusy(error: unknown): boolean {
  const code = prismaErrorCode(error) ?? '';
  if (BUSY.has(code)) return true;
  if (!(error instanceof Error)) return false;
  return (
    error.message === POOL_WAITED || (code === 'P2028' && TRANSACTION_WAITED.test(error.message))
  );
}
