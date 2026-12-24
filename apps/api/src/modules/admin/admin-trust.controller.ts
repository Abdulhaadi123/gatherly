import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import {
  adminAppealPageSchema,
  adminFaceCheckPageSchema,
  adminReviewQuerySchema,
  adminReviewResultSchema,
} from './admin-trust.schemas.js';
import { AdminTrustService } from './admin-trust.service.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';
import { optionalReasonSchema, reasonSchema } from './admin.schemas.js';

const uuid = z.uuid();

@AdminRoute('trust')
@Controller('admin')
export class AdminTrustController {
  constructor(private readonly trust: AdminTrustService) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Get('face-checks')
  @ApiOperation({ summary: 'Face checks to compare with profile photos' })
  @ZodQuery(adminReviewQuerySchema)
  @ZodResponse(200, adminFaceCheckPageSchema)
  faceChecks(
    @Query({ schema: adminReviewQuerySchema }) query: z.infer<typeof adminReviewQuerySchema>,
  ) {
    return this.trust.faceChecks(query);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post('face-checks/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Same person: give the verified tick' })
  @ZodResponse(200, adminReviewResultSchema)
  approveFaceCheck(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.trust.approveFaceCheck(actor, id);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post('face-checks/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Turn the check down, with a reason the person reads' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminReviewResultSchema)
  rejectFaceCheck(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.trust.rejectFaceCheck(actor, id, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post('users/:id/unverify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Take the verified tick away, with a reason the person reads' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminReviewResultSchema)
  unverify(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.trust.unverify(actor, id, body.reason);
  }

  @AdminRoles('ADMIN')
  @Get('appeals')
  @ApiOperation({ summary: 'People asking for a suspension or ban to be looked at again' })
  @ZodQuery(adminReviewQuerySchema)
  @ZodResponse(200, adminAppealPageSchema)
  appeals(
    @Query({ schema: adminReviewQuerySchema }) query: z.infer<typeof adminReviewQuerySchema>,
  ) {
    return this.trust.appeals(query);
  }

  @AdminRoles('ADMIN')
  @Post('appeals/:id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lift the suspension or ban and tell them by email' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminReviewResultSchema)
  acceptAppeal(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.trust.acceptAppeal(actor, id, body.reason);
  }

  @AdminRoles('ADMIN')
  @Post('appeals/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Keep the decision and tell them why by email' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminReviewResultSchema)
  rejectAppeal(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.trust.rejectAppeal(actor, id, body.reason);
  }
}
