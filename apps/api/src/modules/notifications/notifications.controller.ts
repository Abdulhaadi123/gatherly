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
import { z } from 'zod';
import { AllowPending, type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import {
  deviceSchema,
  markReadSchema,
  notificationPageSchema,
  registerDeviceSchema,
  unreadCountSchema,
} from './notifications.schemas.js';
import { NotificationsService } from './notifications.service.js';

@AllowPending()
@ApiBearerAuth()
@ApiTags('notifications')
@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  @ApiOperation({ summary: 'My notifications, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, notificationPageSchema)
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.notifications.list(user.id, query);
  }

  @Get('notifications/unread-count')
  @ApiOperation({ summary: 'Number for the bell badge' })
  @ZodResponse(200, unreadCountSchema)
  unread(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user.id);
  }

  @Post('notifications/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark some (ids) or all notifications as read' })
  @ZodBody(markReadSchema)
  @ZodResponse(200, unreadCountSchema, 'How many were marked')
  markRead(
    @CurrentUser() user: AuthUser,
    @Body({ schema: markReadSchema }) body: z.infer<typeof markReadSchema>,
  ) {
    return this.notifications.markRead(user.id, body);
  }

  @Post('devices')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register this phone for push notifications' })
  @ZodBody(registerDeviceSchema)
  @ZodResponse(200, deviceSchema)
  register(
    @CurrentUser() user: AuthUser,
    @Body({ schema: registerDeviceSchema }) body: z.infer<typeof registerDeviceSchema>,
  ) {
    return this.notifications.registerDevice(user.id, body);
  }

  @Delete('devices/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Stop push notifications to this phone (call on log out)' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<void> {
    await this.notifications.removeDevice(user.id, id);
  }
}
