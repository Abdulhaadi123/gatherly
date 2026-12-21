import { describe, expect, it } from 'vitest';
import { dayChoices, emptyDraft, parseTime, rupees, schedule, stepError, toRequest } from './logic';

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
