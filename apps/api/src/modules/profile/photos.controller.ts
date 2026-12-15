import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AllowPending, type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { PhotosService } from './photos.service.js';
import {
  meSchema,
  registerPhotoSchema,
  setMainPhotoSchema,
  uploadTicketSchema,
  uploadUrlRequestSchema,
} from './profile.schemas.js';

const idParam = z.uuid();

/** Profile photos (up to six). Pictures never pass through the API: they go straight to storage. */
@AllowPending()
@ApiBearerAuth()
@ApiTags('me')
@Controller('me/photos')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Post('upload-url')
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Step 1: get a signed slot to upload a photo to' })
  @ZodBody(uploadUrlRequestSchema)
  @ZodResponse(201, uploadTicketSchema)
  uploadUrl(
    @CurrentUser() user: AuthUser,
    @Body({ schema: uploadUrlRequestSchema }) body: z.infer<typeof uploadUrlRequestSchema>,
  ) {
    return this.photos.createUploadTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Step 2: add the uploaded photo to my profile' })
  @ZodBody(registerPhotoSchema)
  @ZodResponse(201, meSchema)
  register(
    @CurrentUser() user: AuthUser,
    @Body({ schema: registerPhotoSchema }) body: z.infer<typeof registerPhotoSchema>,
  ) {
    return this.photos.register(user.id, body.key);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Make this my main photo' })
  @ZodBody(setMainPhotoSchema)
  @ZodResponse(200, meSchema)
  setMain(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: setMainPhotoSchema }) _body: z.infer<typeof setMainPhotoSchema>,
  ) {
    return this.photos.setMain(user.id, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a photo' })
  @ZodResponse(200, meSchema)
  remove(@CurrentUser() user: AuthUser, @Param('id', { schema: idParam }) id: string) {
    return this.photos.remove(user.id, id);
  }
}
