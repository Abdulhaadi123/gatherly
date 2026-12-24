import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { reportResultSchema, reportSchema } from '../friends/friends.schemas.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import { ParticipationService } from './participation.service.js';
import { PlanProgressService } from './plan-progress.service.js';
import { PlansService } from './plans.service.js';
import {
  answerSchema,
  coverUploadRequestSchema,
  createPlanSchema,
  myListQuerySchema,
  participationResultSchema,
  planDetailSchema,
  planListQuerySchema,
  planDeckSchema,
  planPageSchema,
  planProgressSchema,
  planRequestPageSchema,
  updatePlanSchema,
} from './plans.schemas.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** Plans and skill exchanges: casual meetups that live for a week. Needs an approved profile. */
@ApiBearerAuth()
@ApiTags('plans')
@Controller('plans')
export class PlansController {
  constructor(
    private readonly plans: PlansService,
    private readonly participation: ParticipationService,
    private readonly progress: PlanProgressService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Plans in my city that are for me, or the plans of one circle' })
  @ZodQuery(planListQuerySchema)
  @ZodResponse(200, planPageSchema)
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: planListQuerySchema }) query: z.infer<typeof planListQuerySchema>,
  ) {
    return this.plans.list(user.id, query);
  }

  @Get('deck')
  @ApiOperation({ summary: 'City plans I have not answered or skipped, newest first' })
  @ZodQuery(myListQuerySchema)
  @ZodResponse(200, planDeckSchema)
  deck(
    @CurrentUser() user: AuthUser,
    @Query({ schema: myListQuerySchema }) query: z.infer<typeof myListQuerySchema>,
  ) {
    return this.plans.deck(user.id, query);
  }

  @Get('progress')
  @ApiOperation({ summary: 'How many plans I started a conversation on this week' })
  @ZodResponse(200, planProgressSchema)
  myProgress(@CurrentUser() user: AuthUser) {
    return this.progress.mine(user.id);
  }

  @Delete('skips')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Offer my skipped plans again' })
  async resetSkips(@CurrentUser() user: AuthUser): Promise<void> {
    await this.participation.resetSkips(user.id);
  }

  @Put(':planId/skip')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Swipe past a plan' })
  async skip(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
  ): Promise<void> {
    await this.participation.skip(user.id, planId);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Plans I made' })
  @ZodQuery(myListQuerySchema)
  @ZodResponse(200, planPageSchema)
  mine(
    @CurrentUser() user: AuthUser,
    @Query({ schema: myListQuerySchema }) query: z.infer<typeof myListQuerySchema>,
  ) {
    return this.plans.mine(user.id, query);
  }

  @Get('joined')
  @ApiOperation({ summary: 'Plans I asked to join or am in' })
  @ZodQuery(myListQuerySchema)
  @ZodResponse(200, planPageSchema)
  joinedPlans(
    @CurrentUser() user: AuthUser,
    @Query({ schema: myListQuerySchema }) query: z.infer<typeof myListQuerySchema>,
  ) {
    return this.plans.joined(user.id, query);
  }

  @Post('cover-upload-url')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload the optional cover picture of a plan' })
  @ZodBody(coverUploadRequestSchema)
  @ZodResponse(201, uploadTicketSchema)
  coverTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: coverUploadRequestSchema }) body: z.infer<typeof coverUploadRequestSchema>,
  ) {
    return this.plans.coverTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @Publishes()
  @Throttle({ default: { limit: 15, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Post a plan or a skill exchange' })
  @ZodBody(createPlanSchema)
  @ZodResponse(201, planDetailSchema)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createPlanSchema }) body: z.infer<typeof createPlanSchema>,
  ) {
    return this.plans.create(user.id, body);
  }

  @Get(':planId')
  @ApiOperation({ summary: 'One plan, with who is in' })
  @ZodResponse(200, planDetailSchema)
  detail(@CurrentUser() user: AuthUser, @Param('planId', { schema: id }) planId: string) {
    return this.plans.detail(user.id, planId);
  }

  @Patch(':planId')
  @Publishes()
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @ApiOperation({ summary: 'Give my plan another picture, or stop taking answers' })
  @ZodBody(updatePlanSchema)
  @ZodResponse(200, planDetailSchema)
  update(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Body({ schema: updatePlanSchema }) body: z.infer<typeof updatePlanSchema>,
  ) {
    return this.plans.update(user.id, planId, body);
  }

  @Delete(':planId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel my plan' })
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
  ): Promise<void> {
    await this.plans.cancel(user.id, planId);
  }

  @Post(':planId/join')
  @Throttle({ default: { limit: 40, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask to join a plan' })
  @ZodResponse(200, participationResultSchema)
  join(@CurrentUser() user: AuthUser, @Param('planId', { schema: id }) planId: string) {
    return this.participation.join(user.id, planId);
  }

  @Delete(':planId/participation')
  @ApiOperation({ summary: 'Take back my request, or leave the plan' })
  @ZodResponse(200, participationResultSchema)
  leave(@CurrentUser() user: AuthUser, @Param('planId', { schema: id }) planId: string) {
    return this.participation.leave(user.id, planId);
  }

  @Get(':planId/requests')
  @ApiOperation({ summary: 'People asking to join (author only)' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, planRequestPageSchema)
  requests(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.participation.requests(user.id, planId, query);
  }

  @Post(':planId/requests/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Let someone in, or not (author only)' })
  @ZodBody(answerSchema)
  @ZodResponse(200, participationResultSchema)
  decide(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Param('userId', { schema: id }) userId: string,
    @Body({ schema: answerSchema }) body: z.infer<typeof answerSchema>,
  ) {
    return this.participation.decide(user.id, planId, userId, body.decision);
  }

  @Post(':planId/tag')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Answer being tagged on a plan' })
  @ZodBody(answerSchema)
  @ZodResponse(200, participationResultSchema)
  answerTag(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Body({ schema: answerSchema }) body: z.infer<typeof answerSchema>,
  ) {
    return this.participation.answerTag(user.id, planId, body.decision);
  }

  @Post(':planId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a plan to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.participation.report(user.id, planId, body.reason, body.details);
    return { ok: true as const };
  }
}
