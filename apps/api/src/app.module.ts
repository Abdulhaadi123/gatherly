import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { RedisThrottlerStorage } from './common/throttle/redis-throttler.storage.js';
import { type Env, loadEnv } from './config/env.schema.js';
import { HealthModule } from './modules/health/health.module.js';
import { MetaModule } from './modules/meta/meta.module.js';
import { CacheModule } from './infrastructure/cache/cache.module.js';
import { MailModule } from './infrastructure/mail/mail.module.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { REDIS, RedisModule } from './infrastructure/redis/redis.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { AccountModule } from './modules/account/account.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CirclesModule } from './modules/circles/circles.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { FriendsModule } from './modules/friends/friends.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { PlansModule } from './modules/plans/plans.module.js';
import { PostsModule } from './modules/posts/posts.module.js';
import { SavedModule } from './modules/saved/saved.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ProfileModule } from './modules/profile/profile.module.js';
import { ReferenceDataModule } from './modules/reference-data/reference-data.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: loadEnv }),
    // Infrastructure: adapters to the outside world (database, Redis, email, files).
    PrismaModule,
    RedisModule,
    CacheModule,
    MailModule,
    StorageModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, REDIS],
      useFactory: (config: ConfigService<Env, true>, redis: Redis) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
        ],
        // Shared counters when several instances run; in-memory otherwise.
        storage:
          config.get('THROTTLE_STORAGE', { infer: true }) === 'redis'
            ? new RedisThrottlerStorage(redis)
            : undefined,
      }),
    }),
    // Features.
    AuthModule,
    AccountModule,
    AdminModule,
    ProfileModule,
    UsersModule,
    FriendsModule,
    CirclesModule,
    PostsModule,
    PlansModule,
    EventsModule,
    PaymentsModule,
    ChatModule,
    SavedModule,
    NotificationsModule,
    ReferenceDataModule,
    HealthModule,
    MetaModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
