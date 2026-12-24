import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodResponse } from '../../common/zod/zod-http.js';
import { latestRecapSchema } from './recaps.schemas.js';
import { RecapsService } from './recaps.service.js';

@ApiBearerAuth()
@ApiTags('recaps')
@Controller('recaps')
export class RecapsController {
  constructor(private readonly recaps: RecapsService) {}

  @Get('latest')
  @ApiOperation({ summary: 'Last week in my city: its numbers, who stood out, and my own week' })
  @ZodResponse(200, latestRecapSchema)
  async latest(@CurrentUser() user: AuthUser) {
    return { recap: await this.recaps.latest(user.id) };
  }
}
