import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { type ChatTheme, isChatTheme } from '@/theme/bubbles';

export type DarkModePref = 'system' | 'light' | 'dark';
export interface Prefs {
  /** Chosen app language; null = follow the phone. */
  language: 'en' | 'ar' | null;
  darkMode: DarkModePref;
  /** Home: also show global posts from other cities. */
  globalPosts: boolean;
  /** Home: the "find a circle" card was closed. */
  exploreDismissed: boolean;
  /** The note about staying safe in private chats was read. */
  safetyNoteSeen: boolean;
  /** A Meet card has been answered, so "swipe right to connect" need not be said again. */
  meetHintSeen: boolean;
  /** The last "plans this week" the deck has said something about. */
  planProgressSeen: string | null;
  /** Small sounds while playing. */
  gameSounds: boolean;
  /** The colour of my messages. */
  chatTheme: ChatTheme;
  /** This phone's push registration, to remove on log out. */
  deviceId: string | null;
}

const KEY = 'gatherly.prefs.v1';
const DEFAULTS: Prefs = {
  language: null,
  darkMode: 'system',
  globalPosts: false,
  exploreDismissed: false,
  safetyNoteSeen: false,
  meetHintSeen: false,
  planProgressSeen: null,
  gameSounds: true,
  chatTheme: 'classic',
  deviceId: null,
};

/** Reads stored prefs defensively: a corrupt value falls back to defaults instead of crashing the app. */
export function parsePrefs(raw: string | null): Prefs {
  if (!raw) return DEFAULTS;
  try {
    const value = JSON.parse(raw) as Partial<Prefs>;
    return {
      language: value.language === 'en' || value.language === 'ar' ? value.language : null,
      darkMode: value.darkMode === 'light' || value.darkMode === 'dark' ? value.darkMode : 'system',
      globalPosts: value.globalPosts === true,
      exploreDismissed: value.exploreDismissed === true,
      safetyNoteSeen: value.safetyNoteSeen === true,
      meetHintSeen: value.meetHintSeen === true,
      planProgressSeen: typeof value.planProgressSeen === 'string' ? value.planProgressSeen : null,
      gameSounds: value.gameSounds !== false,
      chatTheme: isChatTheme(value.chatTheme) ? value.chatTheme : 'classic',
      deviceId: typeof value.deviceId === 'string' ? value.deviceId : null,
    };
  } catch {
    return DEFAULTS;
  }
}

let current: Prefs = DEFAULTS;
const listeners = new Set<() => void>();

/** Local, non-secret preferences of this phone: language, dark mode and small Home choices. */
export const prefs = {
  get: (): Prefs => current,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  async load(): Promise<Prefs> {
    current = parsePrefs(await SecureStore.getItemAsync(KEY).catch(() => null));
    listeners.forEach((l) => l());
    return current;
  },
  async set(patch: Partial<Prefs>): Promise<void> {
    current = { ...current, ...patch };
    listeners.forEach((l) => l());
    await SecureStore.setItemAsync(KEY, JSON.stringify(current)).catch(() => undefined);
  },
};

export function usePrefs(): Prefs {
  return useSyncExternalStore(prefs.subscribe, prefs.get, prefs.get);
}
