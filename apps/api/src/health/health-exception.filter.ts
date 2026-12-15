import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Response } from 'express';

/**
 * A failed readiness check answers 503 with Terminus's own body
 * ({ status, info, error, details }) so operators see WHICH dependency is down.
 * The generic error envelope would hide that.
 */
@Catch(ServiceUnavailableException)
export class HealthExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Readiness');

  catch(exception: ServiceUnavailableException, host: ArgumentsHost): void {
    const body = exception.getResponse();
    this.logger.warn({ readiness: body }, 'Readiness check failed');
    host.switchToHttp().getResponse<Response>().status(503).json(body);
  }
}
