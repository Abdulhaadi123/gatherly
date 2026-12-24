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
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import {
  addEventClipSchema,
  addEventPhotoSchema,
  eventClipPageSchema,
  eventClipSchema,
  eventPhotoPageSchema,
  eventPhotoUploadSchema,
} from './event-media.schemas.js';
import { EventMediaService } from './event-media.service.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** Pictures and clips people share from an event. Each one is also a post in the feed. */
@ApiBearerAuth()
@ApiTags('events')
@Controller('events')
export class EventMediaController {
  constructor(private readonly media: EventMediaService) {}

  @Post('photo-upload-url')
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload a picture for a photo wall' })
  @ZodBody(eventPhotoUploadSchema)
  @ZodResponse(201, uploadTicketSchema)
  photoTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: eventPhotoUploadSchema }) body: z.infer<typeof eventPhotoUploadSchema>,
  ) {
    return this.media.photoTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Get('circle/:circleId/photos')
  @ApiOperation({ summary: 'Pictures from the events of a circle, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, eventPhotoPageSchema)
  circlePhotos(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.media.photosOfCircle(user.id, circleId, query);
  }

  @Get(':eventId/photos')
  @ApiOperation({ summary: 'The photo wall of an event, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, eventPhotoPageSchema)
  wall(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.media.photosOfEvent(user.id, eventId, query);
  }

  @Post(':eventId/photos')
  @Publishes()
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add an uploaded picture to the wall (attendees only)' })
  @ZodBody(addEventPhotoSchema)
  async addPhoto(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: addEventPhotoSchema }) body: z.infer<typeof addEventPhotoSchema>,
  ): Promise<void> {
    await this.media.addPhoto(user.id, eventId, body.key);
  }

  @Delete(':eventId/photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a picture I added, or any picture of my event' })
  async removePhoto(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Param('photoId', { schema: id }) photoId: string,
  ): Promise<void> {
    await this.media.remove(user.id, eventId, photoId);
  }

  @Get(':eventId/clips')
  @ApiOperation({ summary: 'Clips from an event, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, eventClipPageSchema)
  clips(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.media.clipsOfEvent(user.id, eventId, query);
  }

  @Post(':eventId/clips')
  @Publishes()
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Share an uploaded clip from the event (attendees only)' })
  @ZodBody(addEventClipSchema)
  @ZodResponse(201, eventClipSchema)
  addClip(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: addEventClipSchema }) body: z.infer<typeof addEventClipSchema>,
  ) {
    return this.media.addClip(user.id, eventId, body);
  }

  @Delete(':eventId/clips/:clipId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a clip I shared, or any clip of my event' })
  async removeClip(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Param('clipId', { schema: id }) clipId: string,
  ): Promise<void> {
    await this.media.remove(user.id, eventId, clipId);
  }
}
