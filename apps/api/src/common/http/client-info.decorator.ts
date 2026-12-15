import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

export interface ClientInfo {
  ip: string;
  userAgent: string | null;
}

/** Caller's IP (already proxy-aware through `trust proxy`) and user agent, trimmed for storage. */
export const Client = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientInfo => {
  const request = ctx
    .switchToHttp()
    .getRequest<{ ip?: string; headers: Record<string, unknown> }>();
  const agent = request.headers['user-agent'];
  return {
    ip: request.ip ?? 'unknown',
    userAgent: typeof agent === 'string' ? agent.slice(0, 255) : null,
  };
});
