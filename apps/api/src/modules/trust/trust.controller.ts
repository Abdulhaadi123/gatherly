import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../../common/auth/auth.types.js';
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { imageUploadRequestSchema } from '../posts/posts.schemas.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import { AppealsService } from './appeals.service.js';
import { FaceChecksService } from './face-checks.service.js';
import { TrustScoresService } from './trust-scores.service.js';
import {
  appealResultSchema,
  appealSchema,
  faceCheckStatusSchema,
  faceCheckSubmitSchema,
  trustScoreInputSchema,
  trustSummarySchema,
} from './trust.schemas.js';

const id = z.uuid();
const HOUR = 3_600_000;
const selfieUploadSchema = imageUploadRequestSchema.pick({ contentType: true, sizeBytes: true });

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

  @Post('upload-url')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload the selfie' })
  @ZodBody(selfieUploadSchema)
  @ZodResponse(201, uploadTicketSchema)
  upload(
    @CurrentUser() user: AuthUser,
    @Body({ schema: selfieUploadSchema }) body: z.infer<typeof selfieUploadSchema>,
  ) {
    return this.checks.createUpload(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send the uploaded selfie to be compared with my main photo' })
  @ZodBody(faceCheckSubmitSchema)
  @ZodResponse(201, faceCheckStatusSchema)
  submit(
    @CurrentUser() user: AuthUser,
    @Body({ schema: faceCheckSubmitSchema }) body: z.infer<typeof faceCheckSubmitSchema>,
  ) {
    return this.checks.submit(user.id, body.key);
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
