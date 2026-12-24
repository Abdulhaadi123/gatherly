import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { promoPageSchema, supportSchema } from './growth.schemas.js';
import { GrowthService } from './growth.service.js';

@ApiBearerAuth()
@ApiTags('growth')
@Controller()
export class GrowthController {
  constructor(private readonly growth: GrowthService) {}

  @Get('promos')
  @ApiOperation({ summary: 'Offers running now in my city' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, promoPageSchema)
  promos(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.growth.promos(user.id, query);
  }

  @Get('support')
  @ApiOperation({ summary: 'How to help with advertising in my city, and who already does' })
  @ZodResponse(200, supportSchema)
  support(@CurrentUser() user: AuthUser) {
    return this.growth.support(user.id);
  }
}
