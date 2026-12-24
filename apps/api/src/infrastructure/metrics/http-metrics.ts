import type { NextFunction, Request, Response } from 'express';
import type { MetricsRegistry } from './registry.js';

/**
 * Times every request. The label is the route's pattern (`/v1/events/:eventId`), never the address:
 * addresses are endless and hold ids.
 */
export function httpMetrics(registry: MetricsRegistry) {
  const took = registry.timing('http_request_duration_seconds', 'Time to answer a request');
  let open = 0;
  registry.gauge('http_requests_in_flight', 'Requests being answered right now', () => open);

  return (req: Request, res: Response, next: NextFunction): void => {
    const start = process.hrtime.bigint();
    open += 1;
    res.once('close', () => {
      open -= 1;
      const route = (req.route as { path?: unknown } | undefined)?.path;
      took(
        {
          method: req.method,
          route: typeof route === 'string' ? route : 'none',
          // Nobody was there any more to read the answer.
          status: res.writableFinished ? res.statusCode : 499,
        },
        Number(process.hrtime.bigint() - start) / 1e9,
      );
    });
    next();
  };
}
