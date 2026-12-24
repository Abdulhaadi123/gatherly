import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';
import { adminOkSchema } from './admin-payments.schemas.js';
import { blockedWordsSchema } from './admin-words.schemas.js';
import { AdminWordsService } from './admin-words.service.js';

@AdminRoute('moderation')
@Controller('admin/blocked-words')
export class AdminWordsController {
  constructor(private readonly words: AdminWordsService) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Get()
  @ApiOperation({ summary: 'What nobody may write where others read it' })
  @ZodResponse(200, blockedWordsSchema)
  list() {
    return this.words.list();
  }

  @AdminRoles('ADMIN')
  @Put()
  @ApiOperation({ summary: 'Replace the list; it applies everywhere within a minute' })
  @ZodBody(blockedWordsSchema)
  @ZodResponse(200, adminOkSchema)
  replace(
    @Acting() actor: Actor,
    @Body({ schema: blockedWordsSchema }) body: z.infer<typeof blockedWordsSchema>,
  ) {
    return this.words.replace(actor, body.words);
  }
}
