import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../../common/auth/auth.types.js';
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { AppealsService } from './appeals.service.js';
import { FaceChecksService } from './face-checks.service.js';
import { TrustScoresService } from './trust-scores.service.js';
import {
  appealResultSchema,
  appealSchema,
  faceCheckStartSchema,
  faceCheckStatusSchema,
  faceCheckSubmitSchema,
  trustScoreInputSchema,
  trustSummarySchema,
} from './trust.schemas.js';

const id = z.uuid();
const HOUR = 3_600_000;

@ApiBearerAuth()
@ApiTags('trust')
@Controller('users')
export class TrustScoresController {
  constructor(private readonly scores: TrustScoresService) {}

  @Put(':userId/trust-score')
  @ApiOperation({ summary: 'Give, or change, my score of somebody out of 5' })
  @ZodBody(trustScoreInputSchema)
  @ZodResponse(200, trustSummarySchema)
  rate(
    @CurrentUser() user: AuthUser,
    @Param('userId', { schema: id }) userId: string,
    @Body({ schema: trustScoreInputSchema }) body: z.infer<typeof trustScoreInputSchema>,
  ) {
    return this.scores.rate(user.id, userId, body.score);
  }
}

@ApiBearerAuth()
@ApiTags('trust')
@Controller('me/face-check')
export class FaceCheckController {
  constructor(private readonly checks: FaceChecksService) {}

  @Get()
  @ApiOperation({ summary: 'Where my photo verification stands' })
  @ZodResponse(200, faceCheckStatusSchema)
  status(@CurrentUser() user: AuthUser) {
    return this.checks.status(user.id);
  }

  @Post('start')
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Begin a face check: what to do, and where the pictures go' })
  @ZodResponse(201, faceCheckStartSchema)
  start(@CurrentUser() user: AuthUser) {
    return this.checks.start(user.id);
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Compare the uploaded pictures with my main photo' })
  @ZodBody(faceCheckSubmitSchema)
  @ZodResponse(201, faceCheckStatusSchema)
  submit(
    @CurrentUser() user: AuthUser,
    @Body({ schema: faceCheckSubmitSchema }) body: z.infer<typeof faceCheckSubmitSchema>,
  ) {
    return this.checks.submit(user.id, body.id);
  }
}

@ApiTags('trust')
@Controller('auth/appeals')
export class AppealsController {
  constructor(private readonly appeals: AppealsService) {}

  @Public()
  @Post()
  @Throttle({ default: { limit: 5, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ask for a suspension or ban to be looked at again' })
  @ZodBody(appealSchema)
  @ZodResponse(201, appealResultSchema)
  async submit(
    @Body({ schema: appealSchema }) body: z.infer<typeof appealSchema>,
    @Client() client: ClientInfo,
  ) {
    await this.appeals.submit(body, client.ip ?? '');
    return { ok: true as const };
  }
}
