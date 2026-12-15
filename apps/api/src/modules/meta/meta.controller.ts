import { Controller, Get, Header } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.types.js';
import type { Env } from '../../config/env.schema.js';
import { AppConfigDto } from './meta.dto.js';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', nativeName: 'English', rtl: false },
  { code: 'ar', nativeName: 'العربية', rtl: true },
] as const;

/**
 * Public, cacheable bootstrap data the apps read on launch before login:
 * force-update gate, languages, server time.
 */
@Public()
@ApiTags('meta')
@Controller('meta')
export class MetaController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Get('app-config')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Launch-time configuration for the mobile app' })
  @ApiOkResponse({ type: AppConfigDto })
  appConfig(): AppConfigDto {
    return {
      name: this.config.get('APP_NAME', { infer: true }),
      apiVersion: '1',
      minSupportedAppVersion: this.config.get('APP_MIN_SUPPORTED_VERSION', { infer: true }),
      defaultLanguage: 'en',
      languages: SUPPORTED_LANGUAGES.map((l) => ({ ...l })),
      serverTime: new Date().toISOString(),
    };
  }
}
