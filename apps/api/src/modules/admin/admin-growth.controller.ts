import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';
import {
  adminCampaignPageSchema,
  adminPictureUploadSchema,
  adminPromoPageSchema,
  adminSupportSchema,
  createCampaignSchema,
  createPromoSchema,
  createSponsorSchema,
  createdSchema,
  supportInstructionsSchema,
  switchSchema,
} from './admin-growth.schemas.js';
import { AdminGrowthService } from './admin-growth.service.js';
import { adminOkSchema } from './admin-payments.schemas.js';

const uuid = z.uuid();
type Paging = z.infer<typeof cursorQuerySchema>;

@AdminRoute('growth')
@AdminRoles('ADMIN')
@Controller('admin/growth')
export class AdminGrowthController {
  constructor(private readonly growth: AdminGrowthService) {}

  @Post('picture-upload-url')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot for the picture of a promo or a logo' })
  @ZodBody(adminPictureUploadSchema)
  @ZodResponse(201, uploadTicketSchema)
  pictureTicket(
    @Acting() actor: Actor,
    @Body({ schema: adminPictureUploadSchema }) body: z.infer<typeof adminPictureUploadSchema>,
  ) {
    return this.growth.pictureTicket(actor.adminId, body.kind, body.contentType, body.sizeBytes);
  }

  // ── Promos ──────────────────────────────────────────────────────────────────────

  @Get('promos')
  @ApiOperation({ summary: 'Every promo, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, adminPromoPageSchema)
  promos(@Query({ schema: cursorQuerySchema }) query: Paging) {
    return this.growth.promos(query);
  }

  @Post('promos')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Put an offer in the Promos list' })
  @ZodBody(createPromoSchema)
  @ZodResponse(201, createdSchema)
  createPromo(
    @Acting() actor: Actor,
    @Body({ schema: createPromoSchema }) body: z.infer<typeof createPromoSchema>,
  ) {
    return this.growth.createPromo(actor, body);
  }

  @Patch('promos/:id')
  @ApiOperation({ summary: 'Show or hide a promo' })
  @ZodBody(switchSchema)
  @ZodResponse(200, createdSchema)
  switchPromo(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: switchSchema }) body: z.infer<typeof switchSchema>,
  ) {
    return this.growth.switchPromo(actor, id, body.isActive);
  }

  // ── Campaigns ───────────────────────────────────────────────────────────────────

  @Get('campaigns')
  @ApiOperation({ summary: 'Notifications to everybody, the weekly recaps among them' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, adminCampaignPageSchema)
  campaigns(@Query({ schema: cursorQuerySchema }) query: Paging) {
    return this.growth.campaigns(query);
  }

  @Post('campaigns')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Notify a city or everybody, now or later' })
  @ZodBody(createCampaignSchema)
  @ZodResponse(201, createdSchema)
  createCampaign(
    @Acting() actor: Actor,
    @Body({ schema: createCampaignSchema }) body: z.infer<typeof createCampaignSchema>,
  ) {
    return this.growth.createCampaign(actor, body);
  }

  @Post('campaigns/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop it, also half way' })
  @ZodResponse(200, createdSchema)
  cancelCampaign(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.growth.cancelCampaign(actor, id);
  }

  // ── "Help Gatherly grow" ────────────────────────────────────────────────────────

  @Get('support')
  @ApiOperation({ summary: 'The bank details and sponsors on the "Help Gatherly grow" page' })
  @ZodResponse(200, adminSupportSchema)
  support() {
    return this.growth.support();
  }

  @Put('support')
  @ApiOperation({ summary: 'Where people who want to help send money. Empty: nowhere' })
  @ZodBody(supportInstructionsSchema)
  @ZodResponse(200, adminOkSchema)
  setSupport(
    @Acting() actor: Actor,
    @Body({ schema: supportInstructionsSchema }) body: z.infer<typeof supportInstructionsSchema>,
  ) {
    return this.growth.setSupportInstructions(actor, body.instructions);
  }

  @Post('sponsors')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a business that helps' })
  @ZodBody(createSponsorSchema)
  @ZodResponse(201, createdSchema)
  createSponsor(
    @Acting() actor: Actor,
    @Body({ schema: createSponsorSchema }) body: z.infer<typeof createSponsorSchema>,
  ) {
    return this.growth.createSponsor(actor, body);
  }

  @Patch('sponsors/:id')
  @ApiOperation({ summary: 'Show or hide a sponsor' })
  @ZodBody(switchSchema)
  @ZodResponse(200, createdSchema)
  switchSponsor(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: switchSchema }) body: z.infer<typeof switchSchema>,
  ) {
    return this.growth.switchSponsor(actor, id, body.isActive);
  }
}
