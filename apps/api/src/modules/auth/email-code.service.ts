import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hmacHex, randomDigits, safeEqual } from '../../common/crypto/tokens.js';
import type { Env } from '../../config/env.schema.js';
import type { EmailCodePurpose } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

const CODE_TTL_MS = 15 * 60_000;
const MAX_ATTEMPTS = 5;

/** Issues and checks 6-digit email codes: hashed at rest, short-lived, attempt-limited, single use. */
@Injectable()
export class EmailCodeService {
  private readonly secret: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {
    this.secret = config.get('ENCRYPTION_KEY', { infer: true });
  }

  /** Creates a fresh code and cancels any earlier unused one. Returns the plain code to email. */
  async issue(userId: string, purpose: EmailCodePurpose): Promise<string> {
    const code = randomDigits(6);
    await this.prisma.$transaction([
      this.prisma.emailCode.updateMany({
        where: { userId, purpose, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
      this.prisma.emailCode.create({
        data: {
          userId,
          purpose,
          codeHash: this.hash(userId, code),
          expiresAt: new Date(Date.now() + CODE_TTL_MS),
        },
      }),
    ]);
    return code;
  }

  /** True once, for the right code. Every guess counts; after 5 the code is dead. */
  async consume(userId: string, purpose: EmailCodePurpose, code: string): Promise<boolean> {
    const record = await this.prisma.emailCode.findFirst({
      where: { userId, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { id: 'desc' },
    });
    if (!record) return false;
    // Counted before it is compared, in one statement: many guesses sent at once still get only five.
    const counted = await this.prisma.emailCode.updateMany({
      where: { id: record.id, consumedAt: null, attempts: { lt: MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count === 0) return false;
    if (!safeEqual(record.codeHash, this.hash(userId, code))) return false;
    // Single use even if two requests race: only one updateMany can flip consumedAt.
    const claimed = await this.prisma.emailCode.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    return claimed.count === 1;
  }

  private hash(userId: string, code: string): string {
    return hmacHex(`${userId}:${code}`, this.secret);
  }
}
