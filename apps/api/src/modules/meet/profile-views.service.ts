import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

/** Who opened whose profile. One row per pair, moved forward on every visit. */
@Injectable()
export class ProfileViewsService {
  private readonly logger = new Logger(ProfileViewsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Never fails the page that is being opened. */
  async record(viewerId: string, viewedId: string): Promise<void> {
    if (viewerId === viewedId) return;
    try {
      await this.prisma.profileView.upsert({
        where: { viewerId_viewedId: { viewerId, viewedId } },
        create: { viewerId, viewedId },
        update: { viewedAt: new Date() },
      });
    } catch (error) {
      this.logger.warn(`Could not record a profile view: ${String(error)}`);
    }
  }
}
