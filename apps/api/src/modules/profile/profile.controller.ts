import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import {
  AllowPending,
  type AuthUser,
  ChecksWords,
  CurrentUser,
} from '../../common/auth/auth.types.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { ActivityService } from './activity.service.js';
import { ChangeRequestsService } from './change-requests.service.js';
import {
  activityCountsSchema,
  changeRequestSchema,
  completeOnboardingSchema,
  createChangeRequestSchema,
  meSchema,
  replaceInterestsSchema,
  replacePromptsSchema,
  replaceSkillsSchema,
  settingsSchema,
  updateProfileSchema,
  updateSettingsSchema,
} from './profile.schemas.js';
import { ProfileService } from './profile.service.js';
import { SettingsService } from './settings.service.js';

/**
 * "My profile". Reachable while the profile is still waiting for approval, because filling it in
 * is exactly what the person is doing at that point.
 */
@AllowPending()
@ApiBearerAuth()
@ApiTags('me')
@Controller('me')
export class ProfileController {
  constructor(
    private readonly profile: ProfileService,
    private readonly settings: SettingsService,
    private readonly requests: ChangeRequestsService,
    private readonly activity: ActivityService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My full profile, with completion % and the next suggested step' })
  @ZodResponse(200, meSchema)
  me(@CurrentUser() user: AuthUser) {
    return this.profile.getMe(user.id);
  }

  @Patch()
  @ChecksWords()
  @ApiOperation({
    summary: 'Edit bio, university, workplace, city, birthday (once), gender (once), language',
  })
  @ZodBody(updateProfileSchema)
  @ZodResponse(200, meSchema)
  update(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateProfileSchema }) body: z.infer<typeof updateProfileSchema>,
  ) {
    return this.profile.updateMe(user.id, body);
  }

  @Post('onboarding/complete')
  // Codes are short: nobody gets to try many.
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send my profile for review (needs birthday, gender, city and a photo)',
  })
  @ZodBody(completeOnboardingSchema)
  @ZodResponse(200, meSchema)
  completeOnboarding(
    @CurrentUser() user: AuthUser,
    @Body({ schema: completeOnboardingSchema }) body: z.infer<typeof completeOnboardingSchema>,
  ) {
    return this.profile.completeOnboarding(user.id, body.referralCode);
  }

  @Put('skills')
  @ApiOperation({ summary: 'Replace what I can teach and want to learn (max 5 each)' })
  @ZodBody(replaceSkillsSchema)
  @ZodResponse(200, meSchema)
  skills(
    @CurrentUser() user: AuthUser,
    @Body({ schema: replaceSkillsSchema }) body: z.infer<typeof replaceSkillsSchema>,
  ) {
    return this.profile.replaceSkills(user.id, body.teach, body.learn);
  }

  @Put('interests')
  @ApiOperation({ summary: 'Replace my interests (max 10)' })
  @ZodBody(replaceInterestsSchema)
  @ZodResponse(200, meSchema)
  interests(
    @CurrentUser() user: AuthUser,
    @Body({ schema: replaceInterestsSchema }) body: z.infer<typeof replaceInterestsSchema>,
  ) {
    return this.profile.replaceInterests(user.id, body.interestIds);
  }

  @Put('prompts')
  @ChecksWords()
  @ApiOperation({ summary: 'Replace my conversation starters (max 3, 200 characters each)' })
  @ZodBody(replacePromptsSchema)
  @ZodResponse(200, meSchema)
  prompts(
    @CurrentUser() user: AuthUser,
    @Body({ schema: replacePromptsSchema }) body: z.infer<typeof replacePromptsSchema>,
  ) {
    return this.profile.replacePrompts(user.id, body.answers);
  }

  @Get('activity')
  @ApiOperation({
    summary:
      'How much I did: events attended, circles, connections, event pictures, and whom I write with most',
  })
  @ZodResponse(200, activityCountsSchema)
  activityCounts(@CurrentUser() user: AuthUser) {
    return this.activity.of(user.id);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Notification, email and privacy switches' })
  @ZodResponse(200, settingsSchema)
  getSettings(@CurrentUser() user: AuthUser) {
    return this.settings.get(user.id);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Change any of the switches' })
  @ZodBody(updateSettingsSchema)
  @ZodResponse(200, settingsSchema)
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateSettingsSchema }) body: z.infer<typeof updateSettingsSchema>,
  ) {
    return this.settings.update(user.id, body);
  }

  @Post('change-requests')
  @ChecksWords()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ask an admin to change my name or gender' })
  @ZodBody(createChangeRequestSchema)
  @ZodResponse(201, changeRequestSchema)
  createRequest(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createChangeRequestSchema }) body: z.infer<typeof createChangeRequestSchema>,
  ) {
    return this.requests.create(user.id, body);
  }

  @Get('change-requests')
  @ApiOperation({ summary: 'My name and gender change requests' })
  @ZodResponse(200, z.array(changeRequestSchema))
  listRequests(@CurrentUser() user: AuthUser) {
    return this.requests.list(user.id);
  }
}
