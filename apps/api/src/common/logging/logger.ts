import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LoggerService } from '@nestjs/common';
import { pino, type Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Env } from '../../config/env.schema.js';

/** Fields that must never reach the logs. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.refreshToken',
  '*.otp',
];

export function createLogger(env: Pick<Env, 'APP_NAME' | 'LOG_LEVEL' | 'NODE_ENV'>): Logger {
  return pino({
    name: env.APP_NAME,
    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    base: { service: env.APP_NAME },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

/** Reuse the caller's request id when it looks sane, otherwise make one. */
export function resolveRequestId(incoming: string | string[] | undefined): string {
  const value = Array.isArray(incoming) ? incoming[0] : incoming;
  return value && SAFE_REQUEST_ID.test(value) ? value : randomUUID();
}

/** One structured log line per request, with the request id on the response header. */
export function createHttpLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req: IncomingMessage, res: ServerResponse) => {
      const id = resolveRequestId(req.headers['x-request-id']);
      res.setHeader('x-request-id', id);
      return id;
    },
    // Probes and monitoring ask every few seconds; they would drown real traffic.
    autoLogging: { ignore: (req) => /^\/(health|metrics)/.test(req.url ?? '') },
    customLogLevel: (_req, res, err) => {
      // Told to come back in a moment: thousands of those are one event, not thousands of faults.
      if (res.statusCode === 503) return 'warn';
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url,
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  });
}

/** Lets Nest's own logs (startup, route mapping, errors) use the same pino instance. */
export class PinoNestLogger implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, ...optional: unknown[]) {
    this.logger.info(this.fields(optional), this.text(message));
  }
  error(message: unknown, ...optional: unknown[]) {
    this.logger.error(this.fields(optional), this.text(message));
  }
  warn(message: unknown, ...optional: unknown[]) {
    this.logger.warn(this.fields(optional), this.text(message));
  }
  debug(message: unknown, ...optional: unknown[]) {
    this.logger.debug(this.fields(optional), this.text(message));
  }
  verbose(message: unknown, ...optional: unknown[]) {
    this.logger.trace(this.fields(optional), this.text(message));
  }
  fatal(message: unknown, ...optional: unknown[]) {
    this.logger.fatal(this.fields(optional), this.text(message));
  }

  private text(message: unknown): string {
    return typeof message === 'string' ? message : JSON.stringify(message);
  }

  /** Nest passes the context (class name) or a stack trace as the last argument. */
  private fields(optional: unknown[]): Record<string, unknown> {
    const last = optional.at(-1);
    return typeof last === 'string' ? { context: last } : {};
  }
}
