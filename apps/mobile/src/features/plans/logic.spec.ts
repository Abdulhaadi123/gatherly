import { describe, expect, it } from 'vitest';
import {
  dayOptions,
  emptyDraft,
  firstInvalidStep,
  parseDay,
  stepError,
  toRequest,
  progressMark,
  progressNote,
  titleFor,
} from './logic';

const regular = emptyDraft({ activity: 'coffee', title: 'Chai after work' });
const skill = emptyDraft({
  kind: 'SKILL_EXCHANGE',
  skillId: 'skill-1',
  skillMode: 'TEACH',
  title: 'Camera basics',
});

describe('plan wizard steps', () => {
  it('step 1 wants an activity, and words for "something else"', () => {
    expect(stepError(0, emptyDraft())).toBe('plans.create.activityRequired');
    expect(stepError(0, emptyDraft({ activity: 'custom', activityCustom: '  ' }))).toBe(
      'plans.create.customRequired',
    );
    expect(stepError(0, emptyDraft({ activity: 'custom', activityCustom: 'Kites' }))).toBeNull();
    expect(stepError(0, regular)).toBeNull();
  });

  it('step 1 of a skill exchange wants a mode and a skill', () => {
    expect(stepError(0, { ...skill, skillMode: null })).toBe('plans.create.modeRequired');
    expect(stepError(0, { ...skill, skillId: null })).toBe('plans.create.skillRequired');
    expect(stepError(0, skill)).toBeNull();
  });

  it('step 2 wants a title', () => {
    expect(stepError(1, { ...regular, title: ' a ' })).toBe('plans.create.titleRequired');
    expect(stepError(1, regular)).toBeNull();
  });

  it('finds the first step with a problem', () => {
    expect(firstInvalidStep(emptyDraft())).toBe(0);
    expect(firstInvalidStep({ ...regular, title: '' })).toBe(1);
    expect(firstInvalidStep(regular)).toBeNull();
  });
});

describe('dayOptions', () => {
  it('is today and the next six days, across a month end', () => {
    expect(dayOptions(new Date(2026, 11, 28, 23, 50))).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('round-trips through parseDay on the local calendar', () => {
    const d = parseDay('2026-12-28');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 28]);
  });
});

describe('toRequest', () => {
  it('trims text and leaves out what is empty', () => {
    expect(toRequest({ ...regular, title: '  Chai  ', area: '   ' }, undefined)).toEqual({
      kind: 'REGULAR',
      activity: 'coffee',
      activityCustom: undefined,
      title: 'Chai',
      coverKey: undefined,
      friendsCount: 0,
      taggedFriendIds: [],
      friendsOnly: false,
      firstTimersWelcome: false,
      day: undefined,
      area: undefined,
      circleId: undefined,
    });
  });

  it('a plan inside a circle is never friends-only', () => {
    const plan = { ...regular, friendsOnly: true };
    expect(toRequest(plan, undefined).friendsOnly).toBe(true);
    expect(toRequest(plan, 'circle-1').friendsOnly).toBe(false);
  });

  it('a skill exchange carries its skill and mode', () => {
    expect(toRequest(skill, undefined, 'key-1')).toMatchObject({
      kind: 'SKILL_EXCHANGE',
      skillId: 'skill-1',
      skillMode: 'TEACH',
      coverKey: 'key-1',
    });
  });
});

describe('the progress of the week', () => {
  const week = { weekStart: '2026-12-21', started: 0, goal: 3, earned: false };

  it('is said once, and again after each step or in another week', () => {
    expect(progressNote(week, null)).toBe('missing');
    expect(progressNote(week, progressMark(week))).toBeNull();
    expect(progressNote({ ...week, started: 1 }, progressMark(week))).toBe('missing');
    expect(progressNote({ ...week, weekStart: '2026-12-28' }, progressMark(week))).toBe('missing');
  });

  it('ends with the badge, and whoever has it is not asked again', () => {
    const done = { ...week, started: 3, earned: true };
    expect(progressNote(done, '2026-12-21:2')).toBe('earned');
    expect(progressNote(done, progressMark(done))).toBeNull();
    expect(progressNote({ ...week, earned: true }, null)).toBeNull();
  });
});

describe('the suggested title', () => {
  const suggest = (activity: string) => `About ${activity}`;

  it('follows the activity until the person writes their own', () => {
    expect(titleFor(emptyDraft({ activity: 'coffee' }), suggest)).toBe('About coffee');
    expect(titleFor(emptyDraft({ activity: 'walk', title: 'About coffee' }), suggest)).toBe(
      'About walk',
    );
    expect(titleFor(emptyDraft({ activity: 'walk', title: 'My own words' }), suggest)).toBe(
      'My own words',
    );
  });

  it('offers nothing for an activity of their own or a skill exchange', () => {
    expect(titleFor(emptyDraft({ activity: 'custom', title: 'About coffee' }), suggest)).toBe('');
    expect(titleFor(emptyDraft({ kind: 'SKILL_EXCHANGE' }), suggest)).toBe('');
  });
});
