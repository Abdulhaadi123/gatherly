import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { decrypt, encrypt } from '../../common/crypto/encryption.js';
import { generateTotpSecret, otpauthUrl, verifyTotp } from '../../common/crypto/totp.js';
import type { ClientInfo } from '../../common/http/client-info.decorator.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { PasswordService } from '../auth/password.service.js';
import { AdminTokenService } from './admin-token.service.js';
import type { CurrentAdminInfo } from './admin.decorators.js';
import { AuditService } from './audit.service.js';

const ISSUER_LABEL = 'Gatherly Admin';
const pendingKey = (adminId: string) => `admin:totp:pending:${adminId}`;

@Injectable()
export class AdminAuthService {
  private readonly encryptionKey: string;
  private readonly maxAttempts: number;
  private readonly lockSeconds: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: AdminTokenService,
    private readonly cache: CacheService,
    private readonly audit: AuditService,
  ) {
    this.encryptionKey = config.get('ENCRYPTION_KEY', { infer: true });
    this.maxAttempts = config.get('LOGIN_MAX_ATTEMPTS', { infer: true });
    this.lockSeconds = config.get('LOGIN_LOCK_SECONDS', { infer: true });
  }

  async login(input: { email: string; password: string; totp?: string }, client: ClientInfo) {
    const failKey = `admin:fail:${client.ip}:${input.email}`;
    if ((await this.cache.getCount(failKey)) >= this.maxAttempts) {
      throw new HttpException(
        { code: 'too_many_attempts', message: 'Too many attempts. Try again later.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const fail = async (code: string, message: string): Promise<never> => {
      await this.cache.increment(failKey, this.lockSeconds);
      throw new UnauthorizedException({ code, message });
    };

    const admin = await this.prisma.adminUser.findUnique({ where: { email: input.email } });
    const passwordOk = admin?.isActive
      ? await this.passwords.verify(admin.passwordHash, input.password)
      : await this.passwords.verifyAgainstDummy(input.password);
    if (!admin || !admin.isActive || !passwordOk)
      return fail('invalid_credentials', 'Email or password is incorrect.');

    let twoFactor = false;
    if (admin.totpSecretEncrypted) {
      if (!input.totp)
        throw new UnauthorizedException({
          code: 'totp_required',
          message: 'Enter the code from your authenticator app.',
        });
      const secret = decrypt(admin.totpSecretEncrypted, this.encryptionKey);
      // A code works once: replaying a sniffed code inside its 90-second window is refused.
      const fresh = await this.cache.claim(`admin:totp:used:${admin.id}:${input.totp}`, 90);
      if (!verifyTotp(secret, input.totp) || !fresh)
        return fail('invalid_totp', 'That code is not valid.');
      twoFactor = true;
    }

    await this.cache.del(failKey);
    await this.prisma.$transaction([
      this.prisma.adminUser.update({
        where: { id: admin.id },
        data: { lastLoginAt: new Date() },
        select: { id: true },
      }),
      this.audit.entry({
        adminId: admin.id,
        action: 'admin.login',
        entityType: 'admin',
        entityId: admin.id,
        ip: client.ip,
        metadata: { twoFactor },
      }),
    ]);
    return {
      token: await this.tokens.sign(admin.id, twoFactor),
      expiresIn: twoFactor ? this.tokens.expiresIn : 900,
      requiresTwoFactorSetup: !twoFactor,
    };
  }

  async beginTwoFactorSetup(admin: CurrentAdminInfo) {
    if (admin.twoFactorEnabled)
      throw new ConflictException({
        code: 'two_factor_enabled',
        message: 'Two-factor is already on.',
      });
    const secret = generateTotpSecret();
    await this.cache.setJson(pendingKey(admin.id), encrypt(secret, this.encryptionKey), 600);
    return { secret, otpauthUrl: otpauthUrl(admin.email, ISSUER_LABEL, secret) };
  }

  async confirmTwoFactor(admin: CurrentAdminInfo, code: string, client: ClientInfo) {
    const sealed = await this.cache.getJson<string>(pendingKey(admin.id));
    if (!sealed)
      throw new BadRequestException({
        code: 'no_setup_in_progress',
        message: 'Start the setup again.',
      });
    const secret = decrypt(sealed, this.encryptionKey);
    if (!verifyTotp(secret, code))
      throw new BadRequestException({ code: 'invalid_totp', message: 'That code is not valid.' });

    await this.prisma.$transaction([
      this.prisma.adminUser.update({
        where: { id: admin.id },
        data: { totpSecretEncrypted: encrypt(secret, this.encryptionKey) },
        select: { id: true },
      }),
      this.audit.entry({
        adminId: admin.id,
        action: 'admin.two_factor_enabled',
        entityType: 'admin',
        entityId: admin.id,
        ip: client.ip,
      }),
    ]);
    await this.cache.del(pendingKey(admin.id));
    return {
      token: await this.tokens.sign(admin.id, true),
      expiresIn: this.tokens.expiresIn,
      requiresTwoFactorSetup: false,
    };
  }
}
