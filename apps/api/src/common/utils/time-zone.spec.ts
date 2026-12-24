import { lastMonday, nextWeekday, startOfDay, wallClock } from './time-zone.js';

describe('time zones', () => {
  it('reads the clock on the wall', () => {
    const at = new Date('2026-12-20T20:30:00Z');
    expect(wallClock(at, 'Asia/Karachi').toISOString()).toBe('2026-12-21T01:30:00.000Z');
  });

  it('finds the Monday a week began, by the clock of the place', () => {
    // Sunday evening in London is already Monday in Karachi.
    const at = new Date('2026-12-20T20:30:00Z');
    expect(lastMonday(at, 'UTC').toISOString().slice(0, 10)).toBe('2026-12-14');
    expect(lastMonday(at, 'Asia/Karachi').toISOString().slice(0, 10)).toBe('2026-12-21');
    expect(lastMonday(new Date('2026-12-21T00:00:00Z'), 'UTC').toISOString()).toBe(
      '2026-12-21T00:00:00.000Z',
    );
  });

  it('finds the next day of a kind, which can be today', () => {
    // Wednesday evening in London is already Thursday in Karachi.
    const at = new Date('2026-12-23T20:30:00Z');
    const next = (zone: string, weekday: number) =>
      nextWeekday(at, zone, weekday).toISOString().slice(0, 10);
    expect(next('UTC', 4)).toBe('2026-12-24');
    expect(next('Asia/Karachi', 4)).toBe('2026-12-24');
    expect(next('Asia/Karachi', 3)).toBe('2026-12-30');
  });

  it('knows when a day begins, also around a clock change', () => {
    const start = (day: string, zone: string) =>
      startOfDay(new Date(`${day}T00:00:00Z`), zone).toISOString();
    expect(start('2026-12-21', 'Asia/Karachi')).toBe('2026-12-20T19:00:00.000Z');
    expect(start('2026-03-29', 'Europe/Berlin')).toBe('2026-03-28T23:00:00.000Z');
    expect(start('2026-03-30', 'Europe/Berlin')).toBe('2026-03-29T22:00:00.000Z');
    expect(start('2026-11-02', 'America/New_York')).toBe('2026-11-02T05:00:00.000Z');
  });
});
