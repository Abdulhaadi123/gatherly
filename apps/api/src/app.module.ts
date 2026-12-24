import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { RedisThrottlerStorage } from './common/throttle/redis-throttler.storage.js';
import { type Env, loadEnv } from './config/env.schema.js';
import { GamesModule } from './modules/games/games.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MetaModule } from './modules/meta/meta.module.js';
import { CacheModule } from './infrastructure/cache/cache.module.js';
import { MetricsModule } from './infrastructure/metrics/metrics.module.js';
import { MailModule } from './infrastructure/mail/mail.module.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { RealtimeModule } from './infrastructure/realtime/realtime.module.js';
import { REDIS, RedisModule } from './infrastructure/redis/redis.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { AccountModule } from './modules/account/account.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { BroadcastsModule } from './modules/broadcasts/broadcasts.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UserThrottlerGuard } from './modules/auth/user-throttler.guard.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CirclesModule } from './modules/circles/circles.module.js';
import { CommentsModule } from './modules/comments/comments.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { GifsModule } from './modules/gifs/gifs.module.js';
import { GrowthModule } from './modules/growth/growth.module.js';
import { FriendsModule } from './modules/friends/friends.module.js';
import { MaintenanceModule } from './modules/maintenance/maintenance.module.js';
import { MeetModule } from './modules/meet/meet.module.js';
import { ModerationModule } from './modules/moderation/moderation.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { PlansModule } from './modules/plans/plans.module.js';
import { PostsModule } from './modules/posts/posts.module.js';
import { SavedModule } from './modules/saved/saved.module.js';
import { LoungeModule } from './modules/lounge/lounge.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ProfileModule } from './modules/profile/profile.module.js';
import { RecapsModule } from './modules/recaps/recaps.module.js';
import { ReferralsModule } from './modules/referrals/referrals.module.js';
import { SmallGroupsModule } from './modules/small-groups/small-groups.module.js';
import { ReferenceDataModule } from './modules/reference-data/reference-data.module.js';
import { ThriftModule } from './modules/thrift/thrift.module.js';
import { TrustModule } from './modules/trust/trust.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { VoiceModule } from './modules/voice/voice.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: loadEnv }),
    // Infrastructure: adapters to the outside world (database, Redis, email, files, monitoring).
    MetricsModule,
    PrismaModule,
    RedisModule,
    CacheModule,
    RealtimeModule,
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
    TrustModule,
    FriendsModule,
    CirclesModule,
    LoungeModule,
    PostsModule,
    PlansModule,
    CommentsModule,
    EventsModule,
    PaymentsModule,
    ChatModule,
    GamesModule,
    VoiceModule,
    MeetModule,
    GifsModule,
    ThriftModule,
    GrowthModule,
    ReferralsModule,
    BroadcastsModule,
    RecapsModule,
    SmallGroupsModule,
    SavedModule,
    NotificationsModule,
    ReferenceDataModule,
    MaintenanceModule,
    ModerationModule,
    HealthModule,
    MetaModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: UserThrottlerGuard }],
})
export class AppModule {}
