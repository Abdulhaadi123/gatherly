import { ApiProperty } from '@nestjs/swagger';

export class LanguageDto {
  @ApiProperty({ example: 'ar', description: 'ISO 639-1 code' })
  code!: string;

  @ApiProperty({ example: 'العربية', description: 'Name written in that language' })
  nativeName!: string;

  @ApiProperty({ description: 'Right-to-left script. The app mirrors its layout when true.' })
  rtl!: boolean;
}

export class AppConfigDto {
  @ApiProperty({ example: 'gatherly-api' })
  name!: string;

  @ApiProperty({ example: '1', description: 'Major API version served at /v{n}' })
  apiVersion!: string;

  @ApiProperty({
    example: '1.0.0',
    description: 'Apps older than this must show a force-update screen',
  })
  minSupportedAppVersion!: string;

  @ApiProperty({ example: 'en' })
  defaultLanguage!: string;

  @ApiProperty({ type: [LanguageDto] })
  languages!: LanguageDto[];

  @ApiProperty({ format: 'date-time', description: 'Server clock, lets the app detect clock skew' })
  serverTime!: string;
}
