import { describe, expect, it } from 'vitest';
import {
  blankTicket,
  changesTo,
  closesIn,
  copyOf,
  dayShades,
  editDraft,
  emptyDraft,
  type ExistingEvent,
  parseTime,
  schedule,
  formError,
  withEnd,
  toRequest,
  byMonth,
  mineUpcoming,
  whenOf,
} from './logic';

const now = new Date(2026, 11, 30, 10, 0);
const complete = () => ({
  ...emptyDraft(),
  cover: { uri: 'file://x', name: 'x.jpg', mimeType: 'image/jpeg', sizeBytes: 1 },
  title: 'Board games',
  description: 'Bring your favourite game.',
  category: 'GAMES' as const,
  day: '2026-12-31',
  time: '18:00',
  durationMinutes: 120,
  area: 'Cantt',
  venue: 'Cafe 7',
  conductAccepted: true,
});

describe('closesIn', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  it.each([
    ['2026-12-01T00:30:00Z', { unit: 'minutes', count: 30 }],
    ['2026-12-02T12:00:00Z', { unit: 'hours', count: 36 }],
    ['2026-12-04T01:00:00Z', { unit: 'days', count: 3 }],
    ['2026-12-01T00:00:00Z', null],
    ['2026-11-30T00:00:00Z', null],
  ])('%s', (iso, expected) => {
    expect(closesIn(iso, now)).toEqual(expected);
  });
});

describe('dayShades', () => {
  it('changes with every new day, however many days are between', () => {
    const at = (day: number, hour: number) => ({
      startsAt: new Date(2026, 11, day, hour).toISOString(),
    });
    expect(dayShades([at(23, 17), at(23, 19), at(25, 9), at(27, 9), at(27, 20)])).toEqual([
      'A',
      'A',
      'B',
      'A',
      'A',
    ]);
  });
});

describe('event draft', () => {
  it('reads times and works out the end from the length', () => {
    expect(parseTime('24:00')).toBeNull();
    const when = schedule({ ...complete(), time: '23:30', durationMinutes: 90 });
    expect(when?.end.getDate()).toBe(1);
  });

  it('takes an end picked by hand, keeping the rest of the worked-out end', () => {
    const draft = { ...complete(), ...withEnd(complete(), { endDay: '2027-01-02' }) };
    expect([draft.durationMinutes, draft.endDay, draft.endTime]).toEqual([
      null,
      '2027-01-02',
      '20:00',
    ]);
    expect(schedule(draft)?.end).toEqual(new Date(2027, 0, 2, 20, 0));
    expect(schedule({ ...draft, endDay: '2026-12-30' })).toBeNull();
  });

  it('names the first thing missing', () => {
    expect(formError(emptyDraft(), now)).toBe('events.create.coverRequired');
    const wrong = (change: object) => formError({ ...complete(), ...change }, now);
    expect(wrong({})).toBeNull();
    expect(wrong({ description: '' })).toBeNull();
    expect(wrong({ day: '2026-12-30', time: '09:00' })).toBe('events.create.timePast');
    expect(wrong({ durationMinutes: null })).toBe('events.create.endRequired');
    expect(wrong({ durationMinutes: null, endTime: '17:00' })).toBe('events.create.endBeforeStart');
    expect(wrong({ durationMinutes: 8 * 24 * 60 })).toBe('events.create.tooLong');
    expect(wrong({ cutoff: '100' })).toBe('events.create.cutoffInvalid');
    expect(wrong({ tickets: [blankTicket('Standard')] })).toBe('events.create.ticketPrice');
    expect(wrong({ tickets: [{ name: 'Standard', price: '100', quantity: '' }] })).toBe(
      'events.create.ticketPrice',
    );
  });

  it('sends prices in paisa and leaves empty limits out', () => {
    const body = toRequest(
      { ...complete(), tickets: [{ name: ' VIP ', price: '1500', quantity: '' }] },
      'key',
    );
    expect(body.ticketTypes).toEqual([{ name: 'VIP', priceMinor: 150_000, quantity: undefined }]);
    expect(body.capacity).toBeUndefined();
  });
});

const existing: ExistingEvent = {
  id: 'e1',
  title: 'Book club',
  description: 'Chapter one and two.',
  category: 'LEARNING',
  skill: null,
  coverUrl: 'https://example.test/c.jpg',
  area: 'Cantt',
  venue: 'Library room 2',
  audience: 'EVERYONE',
  capacity: 12,
  requiresApproval: false,
  startsAt: new Date(2027, 0, 9, 17, 0).toISOString(),
  endsAt: new Date(2027, 0, 9, 19, 0).toISOString(),
  registrationClosesAt: new Date(2027, 0, 9, 13, 0).toISOString(),
  circle: null,
  ticketTypes: [{ name: 'Standard', priceMinor: 50_000 }],
};

describe('copying and changing an event', () => {
  it('copies everything but the day, keeping the picture', () => {
    const copy = copyOf(existing);
    expect(copy.day).toBeNull();
    expect([copy.time, copy.durationMinutes, copy.cutoff]).toEqual(['17:00', 120, '4']);
    expect(copy.tickets).toEqual([{ name: 'Standard', price: '500', quantity: '' }]);
    expect(formError(copy)).toBe('events.create.timeRequired');
    expect(toRequest({ ...copy, day: '2027-02-01' }, undefined).duplicatedFromId).toBe('e1');
  });

  it('sends only what was changed', () => {
    const form = editDraft(existing);
    expect(changesTo(existing, form)).toEqual({});
    expect(changesTo(existing, { ...form, title: ' New name ', capacity: '20' })).toEqual({
      title: 'New name',
      capacity: 20,
    });
    expect(Object.keys(changesTo(existing, { ...form, time: '18:00' }))).toEqual([
      'startsAt',
      'endsAt',
    ]);
  });
});

describe('how soon an event is', () => {
  const now = new Date(2026, 11, 22, 12, 0);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

  it('goes by calendar days', () => {
    expect(whenOf(at(22, 23), at(23, 1), now)).toBe('today');
    expect(whenOf(at(23, 0), at(23, 2), now)).toBe('tomorrow');
    expect(whenOf(at(28, 9), at(28, 10), now)).toBe('thisWeek');
    expect(whenOf(at(29, 9), at(29, 10), now)).toBe('later');
  });

  it('knows what has started and what is over', () => {
    expect(whenOf(at(22, 11), at(22, 13), now)).toBe('now');
    expect(whenOf(at(21, 11), at(21, 13), now)).toBe('ended');
  });

  it('groups a sorted list by month', () => {
    const events = [{ startsAt: at(30, 1) }, { startsAt: at(2, 1) }];
    const groups = byMonth(events, (iso) => String(new Date(iso).getMonth()));
    expect(groups).toEqual([{ month: '11', items: events }]);
  });
});

describe('my events on Home', () => {
  const event = (id: string, day: number) => ({
    id,
    startsAt: new Date(2026, 11, day, 18).toISOString(),
    endsAt: new Date(2026, 11, day, 20).toISOString(),
  });

  it('merges what I attend and what I run, without the past and without doubles', () => {
    const now = new Date(2026, 11, 22);
    const both = event('both', 25);
    const list = mineUpcoming([both, event('old', 1)], [event('soon', 23), both], now);
    expect(list.map((e) => e.id)).toEqual(['soon', 'both']);
  });
});
