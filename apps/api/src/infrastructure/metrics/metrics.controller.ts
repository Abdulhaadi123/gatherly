import {
  Controller,
  Get,
  Header,
  Headers,
  NotFoundException,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth/auth.types.js';
import { safeEqual } from '../../common/crypto/tokens.js';
import type { Env } from '../../config/env.schema.js';
import { MetricsRegistry } from './registry.js';

/** Read by the monitoring system every few seconds. For everybody else it does not exist. */
@Public()
@SkipThrottle()
@ApiExcludeController()
@Controller({ path: 'metrics', version: VERSION_NEUTRAL })
export class MetricsController {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly registry: MetricsRegistry,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  read(@Headers('authorization') authorization = ''): string {
    const token = this.config.get('METRICS_TOKEN', { infer: true });
    if (!token || !safeEqual(authorization, `Bearer ${token}`)) throw new NotFoundException();
    return this.registry.text();
  }
}
