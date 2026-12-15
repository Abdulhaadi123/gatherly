import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { languageQuerySchema } from '../reference-data/reference-data.schemas.js';
import { PublicProfileService, publicProfileSchema } from './public-profile.service.js';

@ApiBearerAuth()
@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly profiles: PublicProfileService) {}

  @Get(':id')
  @ApiOperation({ summary: "Someone's public profile (hidden if blocked either way)" })
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, publicProfileSchema)
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>,
  ) {
    return this.profiles.get(user.id, id, query.lang);
  }
}
