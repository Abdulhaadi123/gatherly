export const EVENT_CATEGORIES = [
  'SOCIAL',
  'GAMES',
  'FOOD_DRINK',
  'ARTS_CRAFTS',
  'SPORTS',
  'OUTDOORS',
  'LEARNING',
  'MUSIC',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const CATEGORY_ICON = {
  SOCIAL: 'people-outline',
  GAMES: 'dice-outline',
  FOOD_DRINK: 'restaurant-outline',
  ARTS_CRAFTS: 'color-palette-outline',
  SPORTS: 'football-outline',
  OUTDOORS: 'leaf-outline',
  LEARNING: 'school-outline',
  MUSIC: 'musical-notes-outline',
} as const;

export const AUDIENCES = ['EVERYONE', 'MEN_ONLY', 'WOMEN_ONLY'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const DURATIONS = [60, 90, 120, 180] as const;
export const CUTOFF_HOURS = [0, 2, 4, 12, 24] as const;
export const MIN_PRICE_RUPEES = 300;
export const MAX_TICKETS = 5;
export const DAYS_AHEAD = 30;
export const WIZARD_STEPS = 3;

/** "Rs 1,000" from an amount in paisa. */
export function rupees(minor: number): string {
  const value = Math.round(minor) / 100;
  return `Rs ${value.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
}

export interface TicketDraft {
  name: string;
  /** As typed, in rupees. */
  price: string;
  quantity: string;
}

export interface EventDraft {
  cover: { uri: string; name: string; mimeType: string; sizeBytes: number } | null;
  title: string;
  description: string;
  category: EventCategory | null;
  /** yyyy-mm-dd in the phone's time. */
  day: string | null;
  /** HH:MM, 24 hour. */
  time: string;
  durationMinutes: number;
  area: string;
  venue: string;
  audience: Audience;
  capacity: string;
  requiresApproval: boolean;
  cutoffHours: number;
  tickets: TicketDraft[];
  conductAccepted: boolean;
}

export const emptyDraft = (): EventDraft => ({
  cover: null,
  title: '',
  description: '',
  category: null,
  day: null,
  time: '18:00',
  durationMinutes: 120,
  area: '',
  venue: '',
  audience: 'EVERYONE',
  capacity: '',
  requiresApproval: false,
  cutoffHours: 4,
  tickets: [],
  conductAccepted: false,
});

const pad = (n: number) => String(n).padStart(2, '0');

/** The next `count` days as yyyy-mm-dd, starting today. */
export function dayChoices(now: Date, count = DAYS_AHEAD): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
}

/** Every half hour of the day. */
export const TIME_CHOICES = Array.from(
  { length: 48 },
  (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`,
);

export function parseTime(value: string): { hours: number; minutes: number } | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return match ? { hours: Number(match[1]), minutes: Number(match[2]) } : null;
}

/** When the event starts and ends, or null while the day or time is missing. */
export function schedule(draft: EventDraft): { start: Date; end: Date } | null {
  const time = parseTime(draft.time);
  if (!draft.day || !time) return null;
  const [year = 0, month = 1, date = 1] = draft.day.split('-').map(Number);
  const start = new Date(year, month - 1, date, time.hours, time.minutes);
  return { start, end: new Date(start.getTime() + draft.durationMinutes * 60_000) };
}

const wholeNumber = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

/** The i18n key of what is missing on a step, or null. The server checks all of it again. */
export function stepError(step: number, draft: EventDraft, now = new Date()): string | null {
  if (step === 0) {
    if (!draft.cover) return 'events.create.coverRequired';
    if (draft.title.trim().length < 3) return 'events.create.titleRequired';
    if (draft.description.trim().length < 10) return 'events.create.descriptionRequired';
    if (!draft.category) return 'events.create.categoryRequired';
  }
  if (step === 1) {
    const when = schedule(draft);
    if (!when) return 'events.create.timeRequired';
    if (when.start <= now) return 'events.create.timePast';
    if (draft.area.trim().length < 2) return 'events.create.areaRequired';
    if (draft.venue.trim().length < 2) return 'events.create.venueRequired';
  }
  if (step === 2) {
    const capacity = draft.capacity.trim();
    if (capacity && !((wholeNumber(capacity) ?? 0) > 0)) return 'events.create.capacityInvalid';
    for (const ticket of draft.tickets) {
      if (!ticket.name.trim()) return 'events.create.ticketName';
      if ((wholeNumber(ticket.price) ?? 0) < MIN_PRICE_RUPEES) return 'events.create.ticketPrice';
      if (ticket.quantity.trim() && !((wholeNumber(ticket.quantity) ?? 0) > 0))
        return 'events.create.capacityInvalid';
    }
    if (!draft.conductAccepted) return 'events.create.conductRequired';
  }
  return null;
}

/** The request body. Only call once every step has passed. */
export function toRequest(draft: EventDraft, coverKey: string, circleId?: string) {
  const when = schedule(draft);
  if (!when || !draft.category) throw new Error('the draft is not complete');
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    category: draft.category,
    circleId,
    startsAt: when.start.toISOString(),
    endsAt: when.end.toISOString(),
    area: draft.area.trim(),
    venue: draft.venue.trim(),
    coverKey,
    audience: draft.audience,
    registrationClosesHoursBefore: draft.cutoffHours,
    capacity: draft.capacity.trim() ? Number(draft.capacity) : undefined,
    requiresApproval: draft.requiresApproval,
    ticketTypes: draft.tickets.map((t) => ({
      name: t.name.trim(),
      priceMinor: Number(t.price) * 100,
      quantity: t.quantity.trim() ? Number(t.quantity) : undefined,
    })),
    coHostIds: [],
    conductAccepted: true as const,
  };
}
