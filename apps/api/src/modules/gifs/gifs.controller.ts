import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import { ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { gifPageSchema, gifQuerySchema } from './gifs.schemas.js';
import { GifsService } from './gifs.service.js';

@ApiBearerAuth()
@ApiTags('gifs')
@Controller('gifs')
export class GifsController {
  constructor(private readonly gifs: GifsService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'GIFs for these words, or the popular ones' })
  @ZodQuery(gifQuerySchema)
  @ZodResponse(200, gifPageSchema)
  find(@Query({ schema: gifQuerySchema }) query: z.infer<typeof gifQuerySchema>) {
    return this.gifs.find(query);
  }
}
