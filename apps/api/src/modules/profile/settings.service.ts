import { Injectable } from '@nestjs/common';
import type { UserSettings } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { UpdateSettingsInput } from './profile.schemas.js';

/** Notification and privacy switches (Settings screen). One row per user, created at signup. */
@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string) {
    // upsert keeps accounts created before a new setting existed working.
    const settings = await this.prisma.userSettings.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
    return this.toDto(settings);
  }

  async update(userId: string, input: UpdateSettingsInput) {
    const save = this.prisma.userSettings.upsert({
      where: { userId },
      update: input,
      create: { userId, ...input },
    });
    if (input.shareDistance !== false) return this.toDto(await save);
    // Sharing turned off: the position is forgotten, not merely hidden.
    const [settings] = await this.prisma.$transaction([
      save,
      this.prisma.user.update({
        where: { id: userId },
        data: { latitude: null, longitude: null },
      }),
    ]);
    return this.toDto(settings);
  }

  private toDto(s: UserSettings) {
    const { userId: _userId, updatedAt: _updatedAt, ...rest } = s;
    return { ...rest, darkMode: rest.darkMode as 'system' | 'light' | 'dark' };
  }
}
