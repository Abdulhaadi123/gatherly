import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../../common/auth/auth.types.js';
import { ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import {
  citySchema,
  interestSchema,
  languageQuerySchema,
  promptQuestionSchema,
  skillSchema,
} from './reference-data.schemas.js';
import { ReferenceDataService } from './reference-data.service.js';

/** Lookup lists the apps need before and during onboarding. Public and cacheable by anyone. */
@Public()
@ApiTags('reference-data')
@Controller()
export class ReferenceDataController {
  constructor(private readonly data: ReferenceDataService) {}

  @Get('cities')
  @Header('Cache-Control', 'public, max-age=3600')
  @ZodResponse(200, z.array(citySchema))
  cities() {
    return this.data.cities();
  }

  @Get('skills')
  @Header('Cache-Control', 'public, max-age=3600')
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, z.array(skillSchema))
  skills(@Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>) {
    return this.data.skills(query.lang);
  }

  @Get('prompts')
  @Header('Cache-Control', 'public, max-age=3600')
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, z.array(promptQuestionSchema))
  prompts(@Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>) {
    return this.data.prompts(query.lang);
  }

  @Get('interests')
  @Header('Cache-Control', 'public, max-age=3600')
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, z.array(interestSchema))
  interests(@Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>) {
    return this.data.interests(query.lang);
  }
}
