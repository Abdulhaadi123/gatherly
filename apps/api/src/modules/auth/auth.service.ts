import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientInfo } from '../../common/http/client-info.decorator.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Env } from '../../config/env.schema.js';
import type { User } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { Mailer } from '../../infrastructure/mail/mailer.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { PresenceService } from '../../infrastructure/realtime/presence.service.js';
import { passwordResetEmail, verificationEmail } from './auth.emails.js';
import type { AuthUserDto, LoginInput, RegisterInput, TokenPair } from './auth.schemas.js';
import { EmailCodeService } from './email-code.service.js';
import { PasswordService, weakPasswordReason } from './password.service.js';
import { TokenService } from './token.service.js';
import { UserStateService } from './user-state.service.js';

const RESEND_COOLDOWN_SECONDS = 60;

export interface AuthSession {
  user: AuthUserDto;
  tokens: TokenPair;
}

export function toAuthUser(
  user: Pick<
    User,
    | 'id'
    | 'displayName'
    | 'email'
    | 'status'
    | 'emailVerifiedAt'
    | 'onboardingCompletedAt'
    | 'language'
  >,
): AuthUserDto {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    status: user.status,
    emailVerified: user.emailVerifiedAt !== null,
    onboardingCompleted: user.onboardingCompletedAt !== null,
    language: user.language === 'ar' ? 'ar' : 'en',
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly maxAttempts: number;
  private readonly lockSeconds: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly codes: EmailCodeService,
    private readonly states: UserStateService,
    private readonly cache: CacheService,
    private readonly mailer: Mailer,
    private readonly presence: PresenceService,
  ) {
    this.maxAttempts = config.get('LOGIN_MAX_ATTEMPTS', { infer: true });
    this.lockSeconds = config.get('LOGIN_LOCK_SECONDS', { infer: true });
  }

  // ── Registration ─────────────────────────────────────────────────────────────────

  async register(input: RegisterInput, client: ClientInfo): Promise<AuthSession> {
    const weak = weakPasswordReason(input.password, input.email);
    if (weak) throw new BadRequestException({ code: 'weak_password', message: weak });

    const passwordHash = await this.passwords.hash(input.password);
    let user: User;
    try {
      // One transaction: the account, its login method and its default settings exist together or not at all.
      user = await this.prisma.user.create({
        data: {
          email: input.email,
          displayName: input.displayName,
          language: input.language,
          termsAcceptedAt: new Date(),
          settings: { create: {} },
          authIdentities: {
            create: { provider: 'EMAIL', providerUserId: input.email, passwordHash },
          },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'email_taken',
          message: 'An account with this email already exists.',
        });
      }
      throw error;
    }

    await this.sendVerificationCode(user);
    return { user: toAuthUser(user), tokens: await this.tokens.startSession(user.id, client) };
  }

  // ── Sign in ──────────────────────────────────────────────────────────────────────

  /**
   * The account an email and password belong to, whatever state it is in. Wrong attempts count
   * towards a temporary lock.
   */
  async checkPassword(email: string, password: string, ip: string) {
    const failKey = `login:fail:${ip}:${email}`;
    if ((await this.cache.getCount(failKey)) >= this.maxAttempts) {
      throw new HttpException(
        {
          code: 'too_many_attempts',
          message: 'Too many attempts. Try again later.',
          details: { retryAfterSeconds: this.lockSeconds },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const identity = await this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: { provider: 'EMAIL', providerUserId: email } },
      include: { user: true },
    });

    // Same work whether or not the account exists, so response time reveals nothing.
    const valid = identity?.passwordHash
      ? await this.passwords.verify(identity.passwordHash, password)
      : await this.passwords.verifyAgainstDummy(password);

    if (!identity || !valid || identity.user.status === 'DELETED') {
      await this.cache.increment(failKey, this.lockSeconds);
      throw new UnauthorizedException({
        code: 'invalid_credentials',
        message: 'Email or password is incorrect.',
      });
    }
    await this.cache.del(failKey);
    return identity.user;
  }

  async login(input: LoginInput, client: ClientInfo): Promise<AuthSession> {
    let user = await this.checkPassword(input.email, input.password, client.ip);
    if (user.status === 'BANNED')
      throw new ForbiddenException({
        code: 'account_banned',
        message: 'This account has been removed.',
      });
    if (user.status === 'SUSPENDED')
      throw new ForbiddenException({
        code: 'account_suspended',
        message: 'This account is suspended.',
      });
    if (user.status === 'DEACTIVATED') {
      // Signing back in is how a paused account comes back, as what it was: someone who paused while
      // waiting for approval is still waiting.
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { status: user.approvedAt ? 'ACTIVE' : 'PENDING_APPROVAL' },
      });
      await this.states.invalidate(user.id);
    }

    await this.presence.seen([user.id]);
    return { user: toAuthUser(user), tokens: await this.tokens.startSession(user.id, client) };
  }

  async refresh(refreshToken: string, client: ClientInfo): Promise<TokenPair> {
    const { userId, tokens } = await this.tokens.rotate(refreshToken, client);
    const state = await this.states.get(userId);
    if (
      !state ||
      state.status === 'DELETED' ||
      state.status === 'DEACTIVATED' ||
      state.status === 'BANNED' ||
      state.status === 'SUSPENDED'
    ) {
      await this.tokens.revokeAllSessions(userId);
      throw new UnauthorizedException({
        code: 'account_unavailable',
        message: 'This account is not available.',
      });
    }
    return tokens;
  }

  logout(sessionId: string): Promise<void> {
    return this.tokens.revokeSession(sessionId);
  }

  logoutEverywhere(userId: string): Promise<void> {
    return this.tokens.revokeAllSessions(userId);
  }

  // ── Email verification ───────────────────────────────────────────────────────────

  async verifyEmail(userId: string, code: string): Promise<void> {
    if (!(await this.codes.consume(userId, 'VERIFY_EMAIL', code))) {
      throw new BadRequestException({
        code: 'invalid_code',
        message: 'This code is wrong or has expired.',
      });
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
      select: { id: true },
    });
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) {
      throw new ConflictException({
        code: 'already_verified',
        message: 'Your email is already verified.',
      });
    }
    if (!(await this.cache.claim(`resend:verify:${userId}`, RESEND_COOLDOWN_SECONDS))) {
      throw new HttpException(
        {
          code: 'resend_too_soon',
          message: 'Please wait a minute before asking for another code.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.sendVerificationCode(user);
  }

  // ── Passwords ────────────────────────────────────────────────────────────────────

  /** Always completes the same way, so the endpoint cannot be used to discover which emails have accounts. */
  async forgotPassword(email: string): Promise<void> {
    const identity = await this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: { provider: 'EMAIL', providerUserId: email } },
      include: { user: true },
    });
    if (!identity || identity.user.status === 'DELETED' || identity.user.status === 'BANNED')
      return;
    if (!(await this.cache.claim(`resend:reset:${identity.userId}`, RESEND_COOLDOWN_SECONDS)))
      return;

    const code = await this.codes.issue(identity.userId, 'RESET_PASSWORD');
    await this.deliver(
      identity.user,
      passwordResetEmail(identity.user.language, identity.user.displayName, code),
    );
  }

  async resetPassword(email: string, code: string, newPassword: string): Promise<void> {
    const weak = weakPasswordReason(newPassword, email);
    if (weak) throw new BadRequestException({ code: 'weak_password', message: weak });

    const identity = await this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: { provider: 'EMAIL', providerUserId: email } },
    });
    const ok = identity ? await this.codes.consume(identity.userId, 'RESET_PASSWORD', code) : false;
    if (!identity || !ok) {
      throw new BadRequestException({
        code: 'invalid_code',
        message: 'This code is wrong or has expired.',
      });
    }

    await this.prisma.authIdentity.update({
      where: { id: identity.id },
      data: { passwordHash: await this.passwords.hash(newPassword) },
    });
    // Receiving the code proves the mailbox is theirs.
    await this.prisma.user.updateMany({
      where: { id: identity.userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
    await this.tokens.revokeAllSessions(identity.userId);
  }

  async changePassword(
    userId: string,
    sessionId: string,
    current: string,
    next: string,
  ): Promise<void> {
    const identity = await this.prisma.authIdentity.findFirst({
      where: { userId, provider: 'EMAIL' },
    });
    if (!identity?.passwordHash) {
      throw new BadRequestException({
        code: 'no_password',
        message: 'This account does not use a password.',
      });
    }
    if (!(await this.passwords.verify(identity.passwordHash, current))) {
      throw new UnauthorizedException({
        code: 'invalid_credentials',
        message: 'Your current password is incorrect.',
      });
    }
    const weak = weakPasswordReason(next, identity.providerUserId);
    if (weak) throw new BadRequestException({ code: 'weak_password', message: weak });

    await this.prisma.authIdentity.update({
      where: { id: identity.id },
      data: { passwordHash: await this.passwords.hash(next) },
    });
    // Every other device must sign in again; this one stays signed in.
    await this.tokens.revokeAllSessions(userId, sessionId);
  }

  async loginMethods(userId: string) {
    const identities = await this.prisma.authIdentity.findMany({
      where: { userId },
      select: { provider: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return {
      methods: identities.map((i) => ({
        provider: i.provider,
        createdAt: i.createdAt.toISOString(),
      })),
    };
  }

  // ── Internals ────────────────────────────────────────────────────────────────────

  private async sendVerificationCode(user: User): Promise<void> {
    const code = await this.codes.issue(user.id, 'VERIFY_EMAIL');
    await this.deliver(user, verificationEmail(user.language, user.displayName, code));
  }

  /** A failed email must never break the request that triggered it; the user can ask again. */
  private async deliver(
    user: Pick<User, 'id' | 'email'>,
    content: { subject: string; text: string },
  ): Promise<void> {
    try {
      await this.mailer.send({ to: user.email, ...content });
    } catch (error) {
      this.logger.error(`Could not send email to user ${user.id}: ${String(error)}`);
    }
  }
}
