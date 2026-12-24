import { Platform } from 'react-native';

/**
 * What the stores sell. Buying goes through Google Play and the App Store (by way of RevenueCat),
 * which needs the store accounts and a development build; until then nothing can be bought here.
 * The prices shown are the planned ones: the store's own price replaces them once connected.
 */
export const STORE_READY = false;
/** Where each store lets people change or cancel what they subscribed to. */
export const MANAGE_URL =
  Platform.OS === 'ios'
    ? 'https://apps.apple.com/account/subscriptions'
    : 'https://play.google.com/store/account/subscriptions';
export const PRICES = { weekly: 500, monthly: 1000, premium: 2000, boost: 1500 } as const;
export const LIKES_PER_DAY = { free: 20, plus: 80 } as const;
/** What Premium adds; the server enforces the same numbers. */
export const PREMIUM = { messagesAMonth: 10, boostHours: 12 } as const;
