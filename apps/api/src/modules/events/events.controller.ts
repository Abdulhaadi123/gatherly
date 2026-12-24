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
import {
  attendeePageSchema,
  attendeeQuerySchema,
  coHostAnswerSchema,
  createEventSchema,
  eventAreasSchema,
  eventCoverUploadSchema,
  eventDetailSchema,
  eventInviteSchema,
  eventListQuerySchema,
  eventPageQuerySchema,
  eventPageSchema,
  inviteResultSchema,
  eventReviewPageSchema,
  registerSchema,
  registrationResultSchema,
  reviewSchema,
  topHostsSchema,
  updateEventSchema,
} from './events.schemas.js';
import { EventsService } from './events.service.js';
import { RegistrationsService } from './registrations.service.js';
import { ReviewsService } from './reviews.service.js';

const id = z.uuid();
const HOUR = 3_600_000;
const decisionSchema = coHostAnswerSchema;

/** Events: listing, hosting, seats and ratings. Needs an approved profile. */
@ApiBearerAuth()
@ApiTags('events')
@Controller('events')
export class EventsController {
  constructor(
    private readonly events: EventsService,
    private readonly registrations: RegistrationsService,
    private readonly reviews: ReviewsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Events in my city, of one circle, or the ones I am going to' })
  @ZodQuery(eventListQuerySchema)
  @ZodResponse(200, eventPageSchema)
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: eventListQuerySchema }) query: z.infer<typeof eventListQuerySchema>,
  ) {
    return this.events.list(user.id, query);
  }

  @Get('hosting')
  @ApiOperation({ summary: 'Events I host or co-host' })
  @ZodQuery(eventPageQuerySchema)
  @ZodResponse(200, eventPageSchema)
  hosting(
    @CurrentUser() user: AuthUser,
    @Query({ schema: eventPageQuerySchema }) query: z.infer<typeof eventPageQuerySchema>,
  ) {
    return this.events.hosting(user.id, query);
  }

  @Get('areas')
  @ApiOperation({ summary: 'Areas of my city with events coming up, busiest first' })
  @ZodResponse(200, eventAreasSchema)
  areas(@CurrentUser() user: AuthUser) {
    return this.events.areas(user.id);
  }

  @Get('top-hosts')
  @ApiOperation({ summary: 'Best-rated hosts in my city' })
  @ZodResponse(200, topHostsSchema)
  topHosts(@CurrentUser() user: AuthUser) {
    return this.reviews.topHosts(user.id);
  }

  @Post('cover-upload-url')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload the cover picture of an event' })
  @ZodBody(eventCoverUploadSchema)
  @ZodResponse(201, uploadTicketSchema)
  coverTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: eventCoverUploadSchema }) body: z.infer<typeof eventCoverUploadSchema>,
  ) {
    return this.events.coverTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @Publishes()
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Publish an event' })
  @ZodBody(createEventSchema)
  @ZodResponse(201, eventDetailSchema)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createEventSchema }) body: z.infer<typeof createEventSchema>,
  ) {
    return this.events.create(user.id, body);
  }

  @Get(':eventId')
  @ApiOperation({ summary: 'One event' })
  @ZodResponse(200, eventDetailSchema)
  detail(@CurrentUser() user: AuthUser, @Param('eventId', { schema: id }) eventId: string) {
    return this.events.detail(user.id, eventId);
  }

  @Patch(':eventId')
  @Publishes()
  @ApiOperation({ summary: 'Change my event before it starts' })
  @ZodBody(updateEventSchema)
  @ZodResponse(200, eventDetailSchema)
  update(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: updateEventSchema }) body: z.infer<typeof updateEventSchema>,
  ) {
    return this.events.update(user.id, eventId, body);
  }

  @Delete(':eventId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel my event; paid tickets get refund requests' })
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
  ): Promise<void> {
    await this.events.cancel(user.id, eventId);
  }

  @Post(':eventId/registration')
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'RSVP or ask for a ticket (repeating it changes nothing)' })
  @ZodBody(registerSchema)
  @ZodResponse(200, registrationResultSchema)
  register(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: registerSchema }) body: z.infer<typeof registerSchema>,
  ) {
    return this.registrations.register(user.id, eventId, body.ticketTypeId);
  }

  @Delete(':eventId/registration')
  @ApiOperation({ summary: 'Take my request back or give up my free seat' })
  @ZodResponse(200, registrationResultSchema)
  leave(@CurrentUser() user: AuthUser, @Param('eventId', { schema: id }) eventId: string) {
    return this.registrations.leave(user.id, eventId);
  }

  @Get(':eventId/attendees')
  @ApiOperation({ summary: 'Who asked, who has to pay, who is coming (hosts only)' })
  @ZodQuery(attendeeQuerySchema)
  @ZodResponse(200, attendeePageSchema)
  attendees(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Query({ schema: attendeeQuerySchema }) query: z.infer<typeof attendeeQuerySchema>,
  ) {
    return this.registrations.attendees(user.id, eventId, query);
  }

  @Post(':eventId/attendees/:registrationId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept or decline a request (hosts only)' })
  @ZodBody(decisionSchema)
  @ZodResponse(200, registrationResultSchema)
  decide(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Param('registrationId', { schema: id }) registrationId: string,
    @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>,
  ) {
    return this.registrations.decide(user.id, eventId, registrationId, body.decision);
  }

  @Post(':eventId/co-host')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Accept or decline being a co-host' })
  @ZodBody(coHostAnswerSchema)
  async coHost(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: coHostAnswerSchema }) body: z.infer<typeof coHostAnswerSchema>,
  ): Promise<void> {
    await this.events.answerCoHost(user.id, eventId, body.decision);
  }

  @Post(':eventId/invites')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask connections to come' })
  @ZodBody(eventInviteSchema)
  @ZodResponse(200, inviteResultSchema)
  invite(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: eventInviteSchema }) body: z.infer<typeof eventInviteSchema>,
  ) {
    return this.events.invite(user.id, eventId, body.userIds);
  }

  @Get(':eventId/reviews')
  @ApiOperation({ summary: 'What people said after the event, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, eventReviewPageSchema)
  eventReviews(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.reviews.ofEvent(user.id, eventId, query);
  }

  @Post(':eventId/review')
  @Publishes()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Rate the host of an event I attended' })
  @ZodBody(reviewSchema)
  async review(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: reviewSchema }) body: z.infer<typeof reviewSchema>,
  ): Promise<void> {
    await this.reviews.add(user.id, eventId, body.rating, body.body);
  }

  @Post(':eventId/reviews/:reviewId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a review to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async reportReview(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Param('reviewId', { schema: id }) reviewId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.reviews.report(user.id, eventId, reviewId, body.reason, body.details);
    return { ok: true as const };
  }

  @Post(':eventId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report an event to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.events.report(user.id, eventId, body.reason, body.details);
    return { ok: true as const };
  }
}
