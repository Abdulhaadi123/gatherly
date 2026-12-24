import { Injectable, Logger } from '@nestjs/common';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { StoreEvent } from './billing.schemas.js';

/** The product ids to create in Google Play and App Store Connect. */
export const PRODUCTS = {
  weekly: 'meet_plus_weekly',
  monthly: 'meet_plus_monthly',
  premium: 'meet_premium_monthly',
  boost: 'profile_boost_12h',
} as const;
const PLAN_OF: Record<string, 'WEEKLY' | 'MONTHLY' | 'PREMIUM'> = {
  [PRODUCTS.weekly]: 'WEEKLY',
  [PRODUCTS.monthly]: 'MONTHLY',
  [PRODUCTS.premium]: 'PREMIUM',
};

const STARTS = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Keeps our copy of what the stores sold. Events repeat and arrive out of order, so every write is
 * an upsert on the store's own id and an older event never shortens a newer one.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async apply(event: StoreEvent): Promise<void> {
    const store = event.store === 'PLAY_STORE' ? ('GOOGLE_PLAY' as const) : ('APPLE' as const);
    if (event.store !== 'PLAY_STORE' && event.store !== 'APP_STORE') return;
    // The app signs the store in with our user id. Anything else is not one of ours.
    const userId = event.app_user_id;
    if (!UUID.test(userId)) return;
    if ((await this.prisma.user.count({ where: { id: userId } })) === 0) {
      this.logger.warn(`Store event for an unknown user (${event.type})`);
      return;
    }
    // Google adds the base plan after a colon: "meet_plus_weekly:base".
    const product = event.product_id.split(':')[0]!;
    if (product === PRODUCTS.boost) return this.boostSold(userId, store, event);
    const plan = PLAN_OF[product];
    if (!plan) return;

    const id = event.original_transaction_id ?? event.transaction_id;
    if (!id) return;
    const key = { store_storeTransactionId: { store, storeTransactionId: id } };
    const expiresAt = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;
    const known = await this.prisma.subscription.findUnique({
      where: key,
      select: { expiresAt: true },
    });
    const stale = known && expiresAt && expiresAt < known.expiresAt;

    if (STARTS.has(event.type)) {
      if (!expiresAt || stale) return;
      const data = { plan, status: 'ACTIVE' as const, autoRenew: true, expiresAt };
      await this.prisma.subscription.upsert({
        where: key,
        create: {
          userId,
          store,
          storeTransactionId: id,
          startsAt: new Date(event.purchased_at_ms ?? Date.now()),
          ...data,
        },
        update: data,
      });
      return;
    }
    if (!known || stale) return;
    const change =
      event.type === 'CANCELLATION'
        ? // Cancelled keeps what was paid for; a refund takes it back.
          event.cancel_reason === 'CUSTOMER_SUPPORT'
          ? { status: 'REFUNDED' as const, autoRenew: false }
          : { autoRenew: false }
        : event.type === 'BILLING_ISSUE'
          ? { status: 'GRACE' as const }
          : event.type === 'EXPIRATION'
            ? { status: 'EXPIRED' as const, autoRenew: false }
            : null;
    if (change) await this.prisma.subscription.update({ where: key, data: change });
  }

  private async boostSold(
    userId: string,
    store: 'GOOGLE_PLAY' | 'APPLE',
    event: StoreEvent,
  ): Promise<void> {
    if (event.type !== 'NON_RENEWING_PURCHASE' || !event.transaction_id) return;
    try {
      await this.prisma.payment.create({
        data: {
          userId,
          purpose: 'PROFILE_BOOST',
          amountMinor: Math.round((event.price_in_purchased_currency ?? 0) * 100),
          currency: event.currency ?? 'PKR',
          provider: store === 'GOOGLE_PLAY' ? 'GOOGLE_PLAY' : 'APPLE_IAP',
          providerRef: event.transaction_id,
          status: 'VERIFIED',
          verifiedAt: new Date(),
        },
      });
    } catch (error) {
      // The same sale told twice.
      if (!isUniqueViolation(error)) throw error;
    }
  }
}
