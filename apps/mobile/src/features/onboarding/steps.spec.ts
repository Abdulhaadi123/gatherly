import { describe, expect, it } from 'vitest';
import type { Draft } from '@/features/profile/edit-form';
import {
  STEP,
  firstInvalidStep,
  stepError,
  stepForMissing,
  toggleSkill,
  visibleSkills,
} from './steps';

const NOW = new Date('2026-12-16T12:00:00Z');

const draft = (over: Partial<Draft> = {}): Draft => ({
  displayName: 'Sana Khan',
  bio: '',
  university: '',
  workplace: '',
  cityId: 'c1',
  dateOfBirth: '2002-04-21',
  gender: 'MALE',
  teach: [],
  learn: [],
  interests: [],
  prompts: [],
  ...over,
});

describe('stepError', () => {
  it('asks for a birthday and a gender on the first step', () => {
    expect(stepError(STEP.name, draft({ dateOfBirth: '' }), false, NOW)).toBe(
      'onboarding.birthdayRequired',
    );
    expect(stepError(STEP.name, draft({ gender: null }), false, NOW)).toBe(
      'onboarding.genderRequired',
    );
    expect(stepError(STEP.name, draft(), false, NOW)).toBeNull();
  });

  it('asks for a name of two letters or more', () => {
    expect(stepError(STEP.name, draft({ displayName: ' S ' }), false, NOW)).toBe('validation.name');
  });

  it('refuses a birthday under 18', () => {
    expect(stepError(STEP.name, draft({ dateOfBirth: '2010-01-01' }), false, NOW)).toBe(
      'validation.age',
    );
  });

  it('lets the skill steps be skipped', () => {
    expect(stepError(STEP.teach, draft(), false, NOW)).toBeNull();
    expect(stepError(STEP.learn, draft(), false, NOW)).toBeNull();
  });

  it('needs a city on the location step, and a photo on the last one', () => {
    expect(stepError(STEP.location, draft({ cityId: null }), false, NOW)).toBe(
      'onboarding.cityRequired',
    );
    expect(stepError(STEP.location, draft(), false, NOW)).toBeNull();
    expect(stepError(STEP.photo, draft(), false, NOW)).toBe('onboarding.photoRequired');
    expect(stepError(STEP.photo, draft(), true, NOW)).toBeNull();
  });
});

describe('firstInvalidStep', () => {
  it('finds the earliest step with a problem', () => {
    expect(firstInvalidStep(draft({ cityId: null }), false, NOW)).toBe(STEP.location);
    expect(firstInvalidStep(draft(), false, NOW)).toBe(STEP.photo);
    expect(firstInvalidStep(draft({ gender: null, cityId: null }), false, NOW)).toBe(STEP.name);
  });

  it('is null when the profile can be sent', () => {
    expect(firstInvalidStep(draft(), true, NOW)).toBeNull();
  });
});

describe('stepForMissing', () => {
  it('maps what the server says is missing to the step that fixes it', () => {
    expect(stepForMissing(['photo'])).toBe(STEP.photo);
    expect(stepForMissing(['city', 'photo'])).toBe(STEP.location);
    expect(stepForMissing(['dateOfBirth', 'city'])).toBe(STEP.name);
    expect(stepForMissing(['gender'])).toBe(STEP.name);
    expect(stepForMissing([])).toBe(STEP.name);
  });
});

describe('toggleSkill', () => {
  it('adds, removes, and never goes over the limit', () => {
    expect(toggleSkill([], 'a')).toEqual(['a']);
    expect(toggleSkill(['a', 'b'], 'a')).toEqual(['b']);
    const five = ['1', '2', '3', '4', '5'];
    expect(toggleSkill(five, '6')).toBe(five);
    expect(toggleSkill(five, '5')).toEqual(['1', '2', '3', '4']);
  });
});

describe('visibleSkills', () => {
  const all = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, name: `Skill ${i}` }));

  it('shows a few suggestions, plus anything already chosen', () => {
    expect(visibleSkills(all, [], { query: '', expanded: false })).toHaveLength(8);
    const withPick = visibleSkills(all, ['s11'], { query: '', expanded: false });
    expect(withPick).toHaveLength(9);
    expect(withPick.at(-1)?.id).toBe('s11');
  });

  it('shows everything after "show more"', () => {
    expect(visibleSkills(all, [], { query: '', expanded: true })).toHaveLength(12);
  });

  it('searches the whole list, ignoring case and spaces around the text', () => {
    expect(
      visibleSkills(all, [], { query: '  SKILL 1 ', expanded: false }).map((s) => s.id),
    ).toEqual(['s1', 's10', 's11']);
    expect(visibleSkills(all, [], { query: 'zzz', expanded: false })).toEqual([]);
  });
});
