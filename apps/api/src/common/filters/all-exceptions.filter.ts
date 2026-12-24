import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { answerBusy } from '../http/busy.js';
import { isDatabaseBusy } from '../prisma/errors.js';

/**
 * The one error shape every client (mobile, admin) can rely on:
 *
 *   { "error": { "code": "not_found", "message": "...", "details": ..., "requestId": "..." } }
 *
 * `code` is stable and machine-readable; `message` is for humans and may change.
 * Unexpected errors never leak their message or stack to the client.
 */
export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

const CODE_BY_STATUS: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  410: 'gone',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'unprocessable',
  429: 'rate_limited',
  500: 'internal_error',
  502: 'bad_gateway',
  503: 'unavailable',
  504: 'timeout',
};

export function codeForStatus(status: number): string {
  return CODE_BY_STATUS[status] ?? (status >= 500 ? 'internal_error' : 'bad_request');
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request & { id?: string }>();
    const requestId = req.id !== undefined ? String(req.id) : undefined;

    // Said as what it is, so that the app asks for a moment instead of reporting a fault, and without a
    // stack for each of the thousands who may be waiting.
    if (isDatabaseBusy(exception)) {
      this.logger.warn({ requestId, reason: (exception as Error).message }, 'Database busy');
      answerBusy(res, requestId);
      return;
    }

    const { status, body } = this.toBody(exception, requestId);

    if (status >= 500) {
      this.logger.error(
        { requestId, err: exception instanceof Error ? exception : String(exception) },
        'Unhandled error',
      );
    }
    if (res.headersSent) return;
    res.status(status).json(body);
  }

  private toBody(
    exception: unknown,
    requestId: string | undefined,
  ): { status: number; body: ErrorBody } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const explicit =
        typeof payload === 'object' && payload !== null
          ? (payload as { code?: unknown; message?: unknown; details?: unknown })
          : {};

      const message =
        typeof payload === 'string'
          ? payload
          : typeof explicit.message === 'string'
            ? explicit.message
            : Array.isArray(explicit.message)
              ? explicit.message.join('; ')
              : exception.message;

      return {
        status,
        body: {
          error: {
            code: typeof explicit.code === 'string' ? explicit.code : codeForStatus(status),
            message,
            ...(explicit.details !== undefined ? { details: explicit.details } : {}),
            ...(requestId ? { requestId } : {}),
          },
        },
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        error: {
          code: 'internal_error',
          message: 'Something went wrong. Please try again.',
          ...(requestId ? { requestId } : {}),
        },
      },
    };
  }
}
