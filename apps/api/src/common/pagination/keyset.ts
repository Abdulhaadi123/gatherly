import { BadRequestException } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Cursors for lists that are not simply "newest id first" (biggest circles, most liked posts...).
 * The cursor carries the sort values of the last row, so the next page is a range scan on the index
 * and keeps working even if that row has since been deleted. Clients treat it as an opaque string.
 */
export const encodeCursor = (value: object): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

export function decodeCursor<T>(value: string, schema: ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')));
  } catch {
    throw new BadRequestException({
      code: 'invalid_cursor',
      message: 'That page link is not valid.',
    });
  }
}
