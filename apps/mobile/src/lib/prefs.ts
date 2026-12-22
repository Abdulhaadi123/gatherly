import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

export type DarkModePref = 'system' | 'light' | 'dark';
export interface Prefs {
  /** Chosen app language; null = follow the phone. */
  language: 'en' | 'ar' | null;
  darkMode: DarkModePref;
  /** Home: also show global posts from other cities. */
  globalPosts: boolean;
  /** Home: the "find a circle" card was closed. */
  exploreDismissed: boolean;
  /** Circle chats whose "stay on topic" note was read. */
  topicNotes: string[];
}

const KEY = 'gatherly.prefs.v1';
const DEFAULTS: Prefs = {
  language: null,
  darkMode: 'system',
  globalPosts: false,
  exploreDismissed: false,
  topicNotes: [],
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
      topicNotes: Array.isArray(value.topicNotes)
        ? value.topicNotes.filter((id) => typeof id === 'string').slice(-100)
        : [],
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
