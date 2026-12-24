import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { coverUploadRequestSchema } from '../circles/circles.schemas.js';
import { reportResultSchema, reportSchema } from '../friends/friends.schemas.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import {
  createListingSchema,
  listingDetailSchema,
  listingListQuerySchema,
  listingPageSchema,
  myListingPageSchema,
} from './thrift.schemas.js';
import { ThriftService } from './thrift.service.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** Second-hand things for sale in my city. Paying and handing over is between the two people. */
@ApiBearerAuth()
@ApiTags('thrift')
@Controller('thrift')
export class ThriftController {
  constructor(private readonly thrift: ThriftService) {}

  @Get()
  @ApiOperation({ summary: 'What is for sale in my city, newest first (and search)' })
  @ZodQuery(listingListQuerySchema)
  @ZodResponse(200, listingPageSchema)
  browse(
    @CurrentUser() user: AuthUser,
    @Query({ schema: listingListQuerySchema }) query: z.infer<typeof listingListQuerySchema>,
  ) {
    return this.thrift.browse(user.id, query);
  }

  @Get('mine')
  @ApiOperation({ summary: 'My listings, whatever became of them' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, myListingPageSchema)
  mine(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.thrift.mine(user.id, query);
  }

  @Post('photo-upload-url')
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Step 1 of selling something: a signed slot for its picture' })
  @ZodBody(coverUploadRequestSchema)
  @ZodResponse(201, uploadTicketSchema)
  photoTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: coverUploadRequestSchema }) body: z.infer<typeof coverUploadRequestSchema>,
  ) {
    return this.thrift.photoTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @Publishes()
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Offer something for sale; it is listed once a moderator approves it' })
  @ZodBody(createListingSchema)
  @ZodResponse(201, listingDetailSchema)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createListingSchema }) body: z.infer<typeof createListingSchema>,
  ) {
    return this.thrift.create(user.id, body);
  }

  @Get(':listingId')
  @ApiOperation({ summary: 'One item and who sells it' })
  @ZodResponse(200, listingDetailSchema)
  detail(@CurrentUser() user: AuthUser, @Param('listingId', { schema: id }) listingId: string) {
    return this.thrift.detail(user.id, listingId);
  }

  @Post(':listingId/sold')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark my item as sold' })
  sold(@CurrentUser() user: AuthUser, @Param('listingId', { schema: id }) listingId: string) {
    return this.thrift.close(user.id, listingId, 'SOLD');
  }

  @Delete(':listingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Take my item off the list' })
  remove(@CurrentUser() user: AuthUser, @Param('listingId', { schema: id }) listingId: string) {
    return this.thrift.close(user.id, listingId, 'REMOVED');
  }

  @Post(':listingId/contact')
  @Publishes()
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Open a chat with the seller; the two need not be connected' })
  @ZodResponse(200, z.object({ conversationId: z.uuid() }))
  contact(@CurrentUser() user: AuthUser, @Param('listingId', { schema: id }) listingId: string) {
    return this.thrift.contact(user.id, listingId);
  }

  @Post(':listingId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report an item to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('listingId', { schema: id }) listingId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.thrift.report(user.id, listingId, body.reason, body.details);
    return { ok: true as const };
  }
}
