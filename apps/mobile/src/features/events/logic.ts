import type { Picture } from '@/features/media/upload';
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
export const DEFAULT_CUTOFF_HOURS = 4;
export const MAX_CUTOFF_HOURS = 72;
/** The longest an event may run; the server enforces the same. */
export const MAX_EVENT_DAYS = 7;
export const MIN_PRICE_RUPEES = 300;
export const MAX_TICKETS = 5;
export const MAX_CO_HOSTS = 5;

export interface TicketDraft {
  name: string;
  /** As typed, in rupees. */
  price: string;
  quantity: string;
}

export interface EventDraft {
  cover: Picture | null;
  title: string;
  description: string;
  category: EventCategory | null;
  skillId: string | null;
  /** yyyy-mm-dd in the phone's time. */
  day: string | null;
  /** HH:MM, 24 hour. Empty until chosen. */
  time: string;
  /** The length, from a chip or an earlier event. Null when the end was picked by hand. */
  durationMinutes: number | null;
  endDay: string | null;
  endTime: string;
  area: string;
  venue: string;
  audience: Audience;
  capacity: string;
  requiresApproval: boolean;
  /** Hours before the start, as typed. Empty means the usual four. */
  cutoff: string;
  tickets: TicketDraft[];
  conductAccepted: boolean;
  coHostIds: string[];
  circleId: string | null;
  /** Set when copying an earlier event; its picture is used unless a new one is chosen. */
  from: { id: string; coverUrl: string } | null;
}

export const emptyDraft = (): EventDraft => ({
  cover: null,
  title: '',
  description: '',
  category: null,
  skillId: null,
  day: null,
  time: '',
  durationMinutes: null,
  endDay: null,
  endTime: '',
  area: '',
  venue: '',
  audience: 'EVERYONE',
  capacity: '',
  requiresApproval: false,
  cutoff: '',
  tickets: [],
  conductAccepted: false,
  coHostIds: [],
  circleId: null,
  from: null,
});

const pad = (n: number) => String(n).padStart(2, '0');

export type When = 'ended' | 'now' | 'today' | 'tomorrow' | 'thisWeek' | 'later';

/** How soon an event is, by the calendar days of the phone (not by 24-hour blocks). */
export function whenOf(startsAt: string, endsAt: string, now = new Date()): When {
  const start = new Date(startsAt);
  if (new Date(endsAt) <= now) return 'ended';
  if (start <= now) return 'now';
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  // Rounded, so a day that is 23 or 25 hours long (clock changes) still counts as one day.
  const days = Math.round((midnight(start) - midnight(now)) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return days < 7 ? 'thisWeek' : 'later';
}

/** What I am going to and what I run, still ahead, soonest first, each once. */
export function mineUpcoming<T extends { id: string; startsAt: string; endsAt: string }>(
  going: T[],
  hosted: T[],
  now = new Date(),
): T[] {
  const all = new Map([...going, ...hosted].map((event) => [event.id, event]));
  return [...all.values()]
    .filter((event) => new Date(event.endsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Events in the order given, under the month they start in. */
export function byMonth<T extends { startsAt: string }>(
  items: T[],
  label: (iso: string) => string,
): { month: string; items: T[] }[] {
  const groups: { month: string; items: T[] }[] = [];
  for (const item of items) {
    const month = label(item.startsAt);
    const last = groups.at(-1);
    if (last?.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }
  return groups;
}

/** How long people can still sign up, in words' units, or null once they cannot. */
export function closesIn(
  iso: string,
  now = Date.now(),
): { unit: 'minutes' | 'hours' | 'days'; count: number } | null {
  const minutes = Math.ceil((Date.parse(iso) - now) / 60_000);
  if (minutes <= 0) return null;
  if (minutes < 60) return { unit: 'minutes', count: minutes };
  const hours = Math.round(minutes / 60);
  // "In 36 hours" says more than "in 2 days".
  return hours < 48
    ? { unit: 'hours', count: hours }
    : { unit: 'days', count: Math.round(hours / 24) };
}

/** For each event, in order, the shade of its day: it changes whenever the day does. */
export function dayShades(items: { startsAt: string }[]): ('A' | 'B')[] {
  let day = '';
  let shade: 'A' | 'B' = 'B';
  return items.map((item) => {
    const its = new Date(item.startsAt).toDateString();
    if (its !== day) {
      day = its;
      shade = shade === 'A' ? 'B' : 'A';
    }
    return shade;
  });
}

/** Every half hour of the day, listed from six in the morning: few events start at night. */
export const TIME_CHOICES = Array.from({ length: 48 }, (_, i) => {
  const half = (i + 12) % 48;
  return `${pad(Math.floor(half / 2))}:${half % 2 ? '30' : '00'}`;
});

export function parseTime(value: string): { hours: number; minutes: number } | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return match ? { hours: Number(match[1]), minutes: Number(match[2]) } : null;
}

function moment(day: string | null, clockText: string): Date | null {
  const time = parseTime(clockText);
  if (!day || !time) return null;
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, time.hours, time.minutes);
}

export const startOf = (draft: EventDraft) => moment(draft.day, draft.time);

/** The end as chosen, whether or not it makes sense yet; null while something is missing. */
export function endOf(draft: EventDraft): Date | null {
  if (draft.durationMinutes === null) return moment(draft.endDay ?? draft.day, draft.endTime);
  const start = startOf(draft);
  return start ? new Date(start.getTime() + draft.durationMinutes * 60_000) : null;
}

/** When the event starts and ends, or null while either is missing or the end is not after. */
export function schedule(draft: EventDraft): { start: Date; end: Date } | null {
  const start = startOf(draft);
  const end = endOf(draft);
  return start && end && end > start ? { start, end } : null;
}

/** Picking an end by hand keeps whatever end was already worked out, then changes one part. */
export function withEnd(
  draft: EventDraft,
  change: { endDay: string } | { endTime: string },
): Partial<EventDraft> {
  const end = endOf(draft);
  return {
    durationMinutes: null,
    endDay: end ? dayOf(end) : draft.endDay,
    endTime: end ? clock(end) : draft.endTime,
    ...change,
  };
}

const wholeNumber = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);
const cutoffOf = (draft: EventDraft) =>
  draft.cutoff.trim() ? wholeNumber(draft.cutoff) : DEFAULT_CUTOFF_HOURS;

function whenError(draft: EventDraft, now: Date): string | null {
  const start = startOf(draft);
  if (!start) return 'events.create.timeRequired';
  if (start <= now) return 'events.create.timePast';
  const end = endOf(draft);
  if (!end) return 'events.create.endRequired';
  if (end <= start) return 'events.create.endBeforeStart';
  if (end.getTime() - start.getTime() > MAX_EVENT_DAYS * 86_400_000) return 'events.create.tooLong';
  return null;
}

export const blankTicket = (name = ''): TicketDraft => ({ name, price: '', quantity: '' });

/** An extra option nobody wrote in does not count; the first one always does. */
const ticketsOf = (draft: EventDraft) =>
  draft.tickets.filter((t, i) => i === 0 || t.name.trim() || t.price.trim() || t.quantity.trim());

function ticketError(tickets: TicketDraft[]): string | null {
  for (const ticket of tickets) {
    if (!ticket.name.trim()) return 'events.create.ticketName';
    if ((wholeNumber(ticket.price) ?? 0) < MIN_PRICE_RUPEES) return 'events.create.ticketPrice';
    if (ticket.quantity.trim() && !((wholeNumber(ticket.quantity) ?? 0) > 0))
      return 'events.create.capacityInvalid';
  }
  return null;
}

/** The i18n key of the first thing missing, or null. The server checks all of it again. */
export function formError(draft: EventDraft, now = new Date()): string | null {
  if (!draft.cover && !draft.from) return 'events.create.coverRequired';
  if (draft.title.trim().length < 3) return 'events.create.titleRequired';
  const when = whenError(draft, now);
  if (when) return when;
  if (draft.area.trim().length < 2) return 'events.create.areaRequired';
  if (draft.venue.trim().length < 2) return 'events.create.venueRequired';
  if (!draft.category) return 'events.create.categoryRequired';
  const cutoff = cutoffOf(draft);
  if (cutoff === null || cutoff > MAX_CUTOFF_HOURS) return 'events.create.cutoffInvalid';
  const capacity = draft.capacity.trim();
  if (capacity && !((wholeNumber(capacity) ?? 0) > 0)) return 'events.create.capacityInvalid';
  const ticket = ticketError(ticketsOf(draft));
  if (ticket) return ticket;
  return draft.conductAccepted ? null : 'events.create.conductRequired';
}

/** The request body. Only call once `formError` is null. */
export function toRequest(draft: EventDraft, coverKey: string | undefined) {
  const when = schedule(draft);
  if (!when || !draft.category) throw new Error('the draft is not complete');
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    category: draft.category,
    skillId: draft.skillId ?? undefined,
    circleId: draft.circleId ?? undefined,
    duplicatedFromId: draft.from?.id,
    startsAt: when.start.toISOString(),
    endsAt: when.end.toISOString(),
    area: draft.area.trim(),
    venue: draft.venue.trim(),
    coverKey,
    audience: draft.audience,
    registrationClosesHoursBefore: cutoffOf(draft) ?? DEFAULT_CUTOFF_HOURS,
    capacity: draft.capacity.trim() ? Number(draft.capacity) : undefined,
    requiresApproval: draft.requiresApproval,
    ticketTypes: ticketsOf(draft).map((t) => ({
      name: t.name.trim(),
      priceMinor: Number(t.price) * 100,
      quantity: t.quantity.trim() ? Number(t.quantity) : undefined,
    })),
    coHostIds: draft.coHostIds,
    conductAccepted: true as const,
  };
}

/** The parts of an existing event a form starts from. */
export interface ExistingEvent {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  skill: { id: string } | null;
  coverUrl: string;
  area: string;
  venue: string | null;
  audience: Audience;
  capacity: number | null;
  requiresApproval: boolean;
  startsAt: string;
  endsAt: string;
  registrationClosesAt: string;
  circle: { id: string } | null;
  ticketTypes: { name: string; priceMinor: number }[];
}

const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** What an event already says, as form values. */
function filled(event: ExistingEvent): EventDraft {
  const start = new Date(event.startsAt);
  const end = new Date(event.endsAt);
  return {
    ...emptyDraft(),
    title: event.title,
    description: event.description,
    category: event.category,
    skillId: event.skill?.id ?? null,
    area: event.area,
    venue: event.venue ?? '',
    audience: event.audience,
    capacity: event.capacity === null ? '' : String(event.capacity),
    requiresApproval: event.requiresApproval,
    time: clock(start),
    durationMinutes: Math.round((end.getTime() - start.getTime()) / 60_000),
    cutoff: String(
      Math.round((start.getTime() - new Date(event.registrationClosesAt).getTime()) / 3_600_000),
    ),
    circleId: event.circle?.id ?? null,
  };
}

/** A new event starting from an earlier one: everything but the day. */
export function copyOf(event: ExistingEvent): EventDraft {
  return {
    ...filled(event),
    tickets: event.ticketTypes.map((t) => ({
      name: t.name,
      price: String(t.priceMinor / 100),
      quantity: '',
    })),
    from: { id: event.id, coverUrl: event.coverUrl },
  };
}

/** The form for changing an event: as `copyOf`, with its day kept. */
export function editDraft(event: ExistingEvent): EventDraft {
  return {
    ...filled(event),
    day: dayOf(new Date(event.startsAt)),
    from: { id: event.id, coverUrl: event.coverUrl },
  };
}

/** Only what was actually changed, so unchanged times do not notify everyone. */
export function changesTo(event: ExistingEvent, draft: EventDraft) {
  const was = editDraft(event);
  const when = schedule(draft);
  const before = schedule(was);
  const moved =
    when?.start.getTime() !== before?.start.getTime() ||
    when?.end.getTime() !== before?.end.getTime();
  return {
    ...(draft.title.trim() !== was.title ? { title: draft.title.trim() } : {}),
    ...(draft.description.trim() !== was.description
      ? { description: draft.description.trim() }
      : {}),
    ...(draft.area.trim() !== was.area ? { area: draft.area.trim() } : {}),
    ...(draft.venue.trim() !== was.venue ? { venue: draft.venue.trim() } : {}),
    ...(draft.capacity.trim() !== was.capacity && draft.capacity.trim()
      ? { capacity: Number(draft.capacity) }
      : {}),
    ...(moved && when
      ? { startsAt: when.start.toISOString(), endsAt: when.end.toISOString() }
      : {}),
  };
}
