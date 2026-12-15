import { describe, expect, it } from 'vitest';
import { type CompletionInput, computeCompletion } from './profile-completion.js';

const empty: CompletionInput = {
  hasMainPhoto: false,
  bio: null,
  cityId: null,
  dateOfBirth: null,
  teachCount: 0,
  learnCount: 0,
  promptCount: 0,
  university: null,
  workplace: null,
  interestCount: 0,
};

describe('computeCompletion', () => {
  it('starts at 0% and suggests a photo first', () => {
    expect(computeCompletion(empty)).toEqual({ percent: 0, nextStep: 'add_photo' });
  });

  it('reaches exactly 100% when everything is filled', () => {
    const full: CompletionInput = {
      hasMainPhoto: true,
      bio: 'Hi',
      cityId: 'c',
      dateOfBirth: new Date(),
      teachCount: 1,
      learnCount: 1,
      promptCount: 1,
      university: 'LUMS',
      workplace: null,
      interestCount: 1,
    };
    expect(computeCompletion(full)).toEqual({ percent: 100, nextStep: null });
  });

  it('moves the suggestion along as steps are done', () => {
    const base = { ...empty, hasMainPhoto: true, cityId: 'c', dateOfBirth: new Date() };
    expect(computeCompletion(base)).toEqual({ percent: 45, nextStep: 'add_learn' });
    expect(computeCompletion({ ...base, learnCount: 2 }).nextStep).toBe('add_teach');
  });

  it('ignores a blank bio and counts either university or workplace', () => {
    expect(computeCompletion({ ...empty, bio: '   ' }).percent).toBe(0);
    expect(computeCompletion({ ...empty, workplace: 'Acme' }).percent).toBe(5);
    expect(computeCompletion({ ...empty, university: 'NUST', workplace: 'Acme' }).percent).toBe(5);
  });
});
