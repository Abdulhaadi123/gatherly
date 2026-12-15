import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { z, type ZodObject, type ZodType } from 'zod';

type JsonSchema = Record<string, unknown>;

/**
 * One Zod schema is the single source of truth: it validates the request at runtime AND
 * becomes the OpenAPI schema, which generates the typed client the apps compile against.
 */
export function toOpenApiSchema(schema: ZodType, io: 'input' | 'output' = 'output'): JsonSchema {
  const json = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io,
    unrepresentable: 'any',
  }) as JsonSchema;
  delete json.$schema;
  return json;
}

/** Documents the request body (pair with `@Body({ schema })`). */
export const ZodBody = (schema: ZodType) => ApiBody({ schema: toOpenApiSchema(schema, 'input') });

/** Documents a response body. */
export const ZodResponse = (status: number, schema: ZodType, description = 'OK') =>
  ApiResponse({ status, description, schema: toOpenApiSchema(schema, 'output') });

/** Documents every field of a query-string schema as a separate query parameter. */
export function ZodQuery(schema: ZodObject) {
  const json = toOpenApiSchema(schema, 'input') as {
    properties?: Record<string, JsonSchema>;
    required?: string[];
  };
  const required = new Set(json.required ?? []);
  return applyDecorators(
    ...Object.entries(json.properties ?? {}).map(([name, property]) =>
      ApiQuery({ name, required: required.has(name), schema: property }),
    ),
  );
}
