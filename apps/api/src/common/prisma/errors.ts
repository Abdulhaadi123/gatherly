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

/** A foreign key points at a row that does not exist. */
export const isForeignKeyViolation = (error: unknown): boolean =>
  prismaErrorCode(error) === 'P2003';

/** `update`/`delete` found no row. */
export const isRecordNotFound = (error: unknown): boolean => prismaErrorCode(error) === 'P2025';
