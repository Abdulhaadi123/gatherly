import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import type { MetricsRegistry } from '../../infrastructure/metrics/registry.js';
import { answerBusy } from './busy.js';

const LOOK_EVERY_MS = 250;
/** Everything waits this long for its turn on the processor. */
const TOO_LATE_MS = 1_000;
/** Once is a hiccup that is over when we see it. Twice in a row, and the server is choking. */
const TOO_OFTEN = 2;
const REPORT_EVERY_MS = 10_000;

/**
 * The last line of defence. When more comes in than this server can answer, a few are told so at once
 * and come back seconds later. Without it everybody waits, every phone gives up and asks again, and the
 * server spends its time on answers nobody is there to read: that is how a rush becomes an outage.
 *
 * The load balancer's and the monitoring's own questions always get through. A server that is busy is
 * not a broken one, and taking it away would push its people onto the next.
 *
 * Comes before the request log: one line each for thousands turned away would be more work than they are.
 */
export function shedLoad(maxOpen: number, metrics: MetricsRegistry, logger: Pick<Logger, 'warn'>) {
  const turnedAway = metrics.counter(
    'http_requests_shed_total',
    'Requests told to come back because the server was full',
  );
  let open = 0;
  let lateInARow = 0;
  let unreported = 0;
  let expected = performance.now() + LOOK_EVERY_MS;
  setInterval(() => {
    const now = performance.now();
    lateInARow = now - expected > TOO_LATE_MS ? lateInARow + 1 : 0;
    expected = now + LOOK_EVERY_MS;
  }, LOOK_EVERY_MS).unref();
  setInterval(() => {
    if (unreported === 0) return;
    logger.warn({ turnedAway: unreported, open }, 'Too busy: some were told to come back');
    unreported = 0;
  }, REPORT_EVERY_MS).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (/^\/(health|metrics)/.test(req.url)) return next();
    const reason = open >= maxOpen ? 'full' : lateInARow >= TOO_OFTEN ? 'slow' : null;
    if (reason) {
      turnedAway({ reason });
      unreported += 1;
      answerBusy(res);
      return;
    }
    open += 1;
    res.once('close', () => (open -= 1));
    next();
  };
}
