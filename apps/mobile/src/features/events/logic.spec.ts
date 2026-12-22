import { describe, expect, it } from 'vitest';
import {
  changesTo,
  copyOf,
  dayChoices,
  editDraft,
  emptyDraft,
  type ExistingEvent,
  parseTime,
  rupees,
  schedule,
  stepError,
  toRequest,
} from './logic';

const now = new Date(2026, 11, 30, 10, 0);
const complete = () => ({
  ...emptyDraft(),
  cover: { uri: 'file://x', name: 'x.jpg', mimeType: 'image/jpeg', sizeBytes: 1 },
  title: 'Board games',
  description: 'Bring your favourite game.',
  category: 'GAMES' as const,
  day: '2026-12-31',
  area: 'Cantt',
  venue: 'Cafe 7',
  conductAccepted: true,
});

describe('event draft', () => {
  it('offers days across the end of a year', () => {
    expect(dayChoices(now, 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });

  it('reads times and works out the end from the length', () => {
    expect(parseTime('24:00')).toBeNull();
    const when = schedule({ ...complete(), time: '23:30', durationMinutes: 90 });
    expect(when?.end.getDate()).toBe(1);
  });

  it('names what is missing on each step', () => {
    expect(stepError(0, emptyDraft(), now)).toBe('events.create.coverRequired');
    expect(stepError(1, { ...complete(), day: '2026-12-30', time: '09:00' }, now)).toBe(
      'events.create.timePast',
    );
    const cheap = { ...complete(), tickets: [{ name: 'Standard', price: '100', quantity: '' }] };
    expect(stepError(2, cheap, now)).toBe('events.create.ticketPrice');
    for (const step of [0, 1, 2]) expect(stepError(step, complete(), now)).toBeNull();
  });

  it('sends prices in paisa and leaves empty limits out', () => {
    const body = toRequest(
      { ...complete(), tickets: [{ name: ' VIP ', price: '1500', quantity: '' }] },
      'key',
    );
    expect(body.ticketTypes).toEqual([{ name: 'VIP', priceMinor: 150_000, quantity: undefined }]);
    expect(body.capacity).toBeUndefined();
  });

  it('writes money in rupees', () => {
    expect(rupees(150_000)).toBe('Rs 1,500');
  });
});

const existing: ExistingEvent = {
  id: 'e1',
  title: 'Book club',
  description: 'Chapter one and two.',
  category: 'LEARNING',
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
    expect([copy.time, copy.durationMinutes, copy.cutoffHours]).toEqual(['17:00', 120, 4]);
    expect(copy.tickets).toEqual([{ name: 'Standard', price: '500', quantity: '' }]);
    expect(stepError(0, copy)).toBeNull();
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
