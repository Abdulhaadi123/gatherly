import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { languageQuerySchema } from '../reference-data/reference-data.schemas.js';
import { MeetPlusService } from './meet-plus.service.js';
import { MeetTravelService } from './meet-travel.service.js';
import {
  deckQuerySchema,
  meetCardSchema,
  meetDeckSchema,
  meetLocationSchema,
  meetMessageResultSchema,
  meetMessageSchema,
  meetPeopleQuerySchema,
  meetPeopleSchema,
  meetStatusSchema,
  startBoostSchema,
  swipeResultSchema,
  swipeSchema,
  travelCitiesSchema,
  travelSchema,
} from './meet.schemas.js';
import { MeetService } from './meet.service.js';

@ApiBearerAuth()
@ApiTags('meet')
@Controller('meet')
export class MeetController {
  constructor(
    private readonly meet: MeetService,
    private readonly plus: MeetPlusService,
    private readonly travel: MeetTravelService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Where I stand: likes left, Meet Plus, boost and the counts' })
  @ZodResponse(200, meetStatusSchema)
  status(@CurrentUser() user: AuthUser) {
    return this.meet.status(user.id);
  }

  @Get('deck')
  @ApiOperation({ summary: 'The next people to show' })
  @ZodQuery(deckQuerySchema)
  @ZodResponse(200, meetDeckSchema)
  deck(
    @CurrentUser() user: AuthUser,
    @Query({ schema: deckQuerySchema }) query: z.infer<typeof deckQuerySchema>,
  ) {
    return this.meet.deck(user.id, query);
  }

  // Swiping is quick work for a thumb, not for a script.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('swipes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Like or pass' })
  @ZodBody(swipeSchema)
  @ZodResponse(200, swipeResultSchema)
  swipe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: swipeSchema }) body: z.infer<typeof swipeSchema>,
  ) {
    return this.meet.swipe(user.id, body);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('messages')
  @Publishes()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Message someone before matching (Meet Premium, 10 a month)' })
  @ZodBody(meetMessageSchema)
  @ZodResponse(200, meetMessageResultSchema)
  message(
    @CurrentUser() user: AuthUser,
    @Body({ schema: meetMessageSchema }) body: z.infer<typeof meetMessageSchema>,
  ) {
    return this.meet.message(user.id, body);
  }

  @Get('travel/cities')
  @ApiOperation({ summary: 'Cities of my country that Travel Mode can go to' })
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, travelCitiesSchema)
  travelCities(
    @CurrentUser() user: AuthUser,
    @Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>,
  ) {
    return this.travel.cities(user.id, query.lang);
  }

  @Put('travel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Browse another city (the first day is free), or go back home' })
  @ZodBody(travelSchema)
  async goTo(
    @CurrentUser() user: AuthUser,
    @Body({ schema: travelSchema }) body: z.infer<typeof travelSchema>,
  ): Promise<void> {
    const plus = await this.plus.plusOf(user.id);
    await this.travel.choose(user.id, body.cityId, plus?.plan === 'premium');
  }

  @Get('liked-you')
  @ApiOperation({ summary: 'Who liked me and has no answer yet (monthly Plus or Premium)' })
  @ZodQuery(meetPeopleQuerySchema)
  @ZodResponse(200, meetPeopleSchema)
  likedYou(
    @CurrentUser() user: AuthUser,
    @Query({ schema: meetPeopleQuerySchema }) query: z.infer<typeof meetPeopleQuerySchema>,
  ) {
    return this.meet.likedYou(user.id, query);
  }

  @Get('viewers')
  @ApiOperation({ summary: 'Who opened my profile (Meet Plus)' })
  @ZodQuery(meetPeopleQuerySchema)
  @ZodResponse(200, meetPeopleSchema)
  viewers(
    @CurrentUser() user: AuthUser,
    @Query({ schema: meetPeopleQuerySchema }) query: z.infer<typeof meetPeopleQuerySchema>,
  ) {
    return this.meet.viewers(user.id, query);
  }

  @Get('preview')
  @ApiOperation({ summary: 'My own card as others see it' })
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, meetCardSchema)
  preview(
    @CurrentUser() user: AuthUser,
    @Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>,
  ) {
    return this.meet.preview(user.id, query.lang);
  }

  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Put('location')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Where I am, for distances (only while I share them)' })
  @ZodBody(meetLocationSchema)
  async location(
    @CurrentUser() user: AuthUser,
    @Body({ schema: meetLocationSchema }) body: z.infer<typeof meetLocationSchema>,
  ): Promise<void> {
    await this.meet.setLocation(user.id, body);
  }

  @Post('boost')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Start a boost: 12 hours near the top of decks' })
  @ZodBody(startBoostSchema)
  async boost(
    @CurrentUser() user: AuthUser,
    @Body({ schema: startBoostSchema }) body: z.infer<typeof startBoostSchema>,
  ): Promise<void> {
    await this.plus.startBoost(user.id, body);
  }
}
