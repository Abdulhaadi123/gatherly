import { Controller, Get, Inject, UseFilters, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthCheck, HealthCheckService, HealthIndicatorService } from '@nestjs/terminus';
import type { Redis } from 'ioredis';
import { Public } from '../../common/auth/auth.types.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { REDIS } from '../../infrastructure/redis/redis.module.js';
import { HealthExceptionFilter } from './health-exception.filter.js';

/**
 * Two probes, two meanings (load balancers and orchestrators need both):
 *  - live:  the process is up. Never touches dependencies, so a database
 *           outage cannot make the orchestrator kill healthy servers.
 *  - ready: dependencies answer. Failing takes the instance out of rotation.
 */
@ApiTags('health')
@SkipThrottle()
@UseFilters(HealthExceptionFilter)
@Public()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe: the process is running' })
  @ApiOkResponse({ schema: { example: { status: 'ok', uptimeSeconds: 42 } } })
  live() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness probe: database and Redis answer' })
  ready() {
    return this.health.check([
      () =>
        this.indicator
          .check('database')
          .attempt(async () => {
            await this.prisma.$queryRaw`SELECT 1`;
          })
          .withTimeout(2_000),
      () =>
        this.indicator
          .check('redis')
          .attempt(async () => {
            await this.redis.ping();
          })
          .withTimeout(2_000),
    ]);
  }
}
