import { Controller, Delete, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { SavedService } from './saved.service.js';
import {
  type SavedKind,
  savedCirclePageSchema,
  savedEventPageSchema,
  savedKindSchema,
  savedPersonPageSchema,
  savedPlanPageSchema,
  savedStateSchema,
  savedSummarySchema,
} from './saved.schemas.js';

const id = z.uuid();
const HOUR = 3_600_000;
type Query_ = z.infer<typeof cursorQuerySchema>;

/** My bookmarks: circles, plans and people. Nobody else can see them. */
@ApiBearerAuth()
@ApiTags('saved')
@Controller('saved')
export class SavedController {
  constructor(private readonly saved: SavedService) {}

  @Get('summary')
  @ApiOperation({ summary: 'How many things I saved' })
  @ZodResponse(200, savedSummarySchema)
  summary(@CurrentUser() user: AuthUser) {
    return this.saved.summary(user.id);
  }

  @Get('circles')
  @ApiOperation({ summary: 'Circles I saved, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, savedCirclePageSchema)
  circles(@CurrentUser() user: AuthUser, @Query({ schema: cursorQuerySchema }) query: Query_) {
    return this.saved.savedCircles(user.id, query);
  }

  @Get('plans')
  @ApiOperation({ summary: 'Plans I saved, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, savedPlanPageSchema)
  plans(@CurrentUser() user: AuthUser, @Query({ schema: cursorQuerySchema }) query: Query_) {
    return this.saved.savedPlans(user.id, query);
  }

  @Get('events')
  @ApiOperation({ summary: 'Events I saved, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, savedEventPageSchema)
  events(@CurrentUser() user: AuthUser, @Query({ schema: cursorQuerySchema }) query: Query_) {
    return this.saved.savedEvents(user.id, query);
  }

  @Get('people')
  @ApiOperation({ summary: 'People I saved, newest first' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, savedPersonPageSchema)
  people(@CurrentUser() user: AuthUser, @Query({ schema: cursorQuerySchema }) query: Query_) {
    return this.saved.savedPeople(user.id, query);
  }

  @Get(':kind/:targetId')
  @ApiOperation({ summary: 'Have I saved this?' })
  @ZodResponse(200, savedStateSchema)
  state(
    @CurrentUser() user: AuthUser,
    @Param('kind', { schema: savedKindSchema }) kind: SavedKind,
    @Param('targetId', { schema: id }) targetId: string,
  ) {
    return this.saved.isSaved(user.id, kind, targetId);
  }

  @Put(':kind/:targetId')
  @Throttle({ default: { limit: 300, ttl: HOUR } })
  @ApiOperation({ summary: 'Save a circle, plan or person (repeating it changes nothing)' })
  @ZodResponse(200, savedStateSchema)
  save(
    @CurrentUser() user: AuthUser,
    @Param('kind', { schema: savedKindSchema }) kind: SavedKind,
    @Param('targetId', { schema: id }) targetId: string,
  ) {
    return this.saved.save(user.id, kind, targetId);
  }

  @Delete(':kind/:targetId')
  @Throttle({ default: { limit: 300, ttl: HOUR } })
  @ApiOperation({ summary: 'Remove a bookmark' })
  @ZodResponse(200, savedStateSchema)
  unsave(
    @CurrentUser() user: AuthUser,
    @Param('kind', { schema: savedKindSchema }) kind: SavedKind,
    @Param('targetId', { schema: id }) targetId: string,
  ) {
    return this.saved.unsave(user.id, kind, targetId);
  }
}
