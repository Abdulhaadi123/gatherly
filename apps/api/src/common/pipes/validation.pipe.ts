import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';

/**
 * Validates every `@Body({ schema })`, `@Query({ schema })` and `@Param(name, { schema })`.
 * A failure becomes the standard error envelope with a stable code and per-field details.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new BadRequestException({
        code: 'validation_failed',
        message: 'Some fields are invalid.',
        details: issues.map((issue) => ({
          path: (issue.path ?? [])
            .map((segment) => (typeof segment === 'object' ? String(segment.key) : String(segment)))
            .join('.'),
          message: issue.message,
        })),
      }),
  });
}
