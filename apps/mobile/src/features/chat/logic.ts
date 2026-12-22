/** Where a chat's name leads: the person, circle, event or plan it belongs to. */
export function chatSource(kind: 'direct' | 'circle' | 'event' | 'plan', refId: string): string {
  const folder = { direct: 'users', circle: 'circles', event: 'events', plan: 'plans' }[kind];
  return `/${folder}/${refId}`;
}

export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const CHAT_TABS = ['people', 'circles', 'events'] as const;
export type ChatTab = (typeof CHAT_TABS)[number];

export const MUTE_HOURS = [8, 168, 8760] as const;
export const MAX_GROUP_MEMBERS = 50;
export const MAX_VOICE_MS = 5 * 60_000;

/**
 * An id the phone gives a message so a retry is not posted twice. It only has to be unlikely to
 * repeat, not secret, so no crypto module is needed.
 */
export function newClientId(random: () => number = Math.random): string {
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(random() * 16).toString(16)).join('');
  const variant = (8 + Math.floor(random() * 4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

/** Joins two newest-first lists of messages, the newer copy of a message winning. */
export function mergeNewestFirst<T extends { id: string }>(fresh: T[], known: T[]): T[] {
  const ids = new Set(fresh.map((m) => m.id));
  // Ids are time-ordered, so sorting by id is sorting by time.
  return [...fresh, ...known.filter((m) => !ids.has(m.id))].sort((a, b) =>
    a.id < b.id ? 1 : a.id > b.id ? -1 : 0,
  );
}

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** True when `message` starts a new day compared with the older one above it. */
export function startsDay(message: { createdAt: string }, older?: { createdAt: string }): boolean {
  return !older || dayKey(older.createdAt) !== dayKey(message.createdAt);
}

export type DayLabel = 'today' | 'yesterday' | 'date';

export function dayLabel(iso: string, now = new Date()): DayLabel {
  if (dayKey(iso) === dayKey(now.toISOString())) return 'today';
  const before = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return dayKey(iso) === dayKey(before.toISOString()) ? 'yesterday' : 'date';
}

/** "1:05" for a voice note. */
export function clockOf(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Consecutive messages of one person are drawn as one block. */
export function sameBlock(
  message: { sender: { id: string } | null; kind: string; createdAt: string },
  older?: { sender: { id: string } | null; kind: string; createdAt: string },
): boolean {
  return (
    older !== undefined &&
    older.kind !== 'SYSTEM' &&
    message.kind !== 'SYSTEM' &&
    older.sender?.id === message.sender?.id &&
    !startsDay(message, older) &&
    Date.parse(message.createdAt) - Date.parse(older.createdAt) < 5 * 60_000
  );
}
