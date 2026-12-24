import type { Response } from 'express';

/** Not everybody after the same two seconds: they would all be back in the same moment. */
const retryAfterSeconds = () => 2 + Math.floor(Math.random() * 4);

/** Says that this moment is too much, as something that passes and not as a fault. */
export function answerBusy(res: Response, requestId?: string): void {
  if (res.headersSent) return;
  res.setHeader('Retry-After', retryAfterSeconds());
  res.status(503).json({
    error: {
      code: 'busy',
      message: 'Very busy right now. Please try again in a moment.',
      ...(requestId ? { requestId } : {}),
    },
  });
}
