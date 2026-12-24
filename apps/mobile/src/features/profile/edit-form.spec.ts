import { describe, expect, it } from 'vitest';
import { type Draft, diffDraft } from './edit-form';

const base: Draft = {
  displayName: 'Sana Khan',
  bio: 'Hello',
  university: '',
  workplace: '',
  cityId: 'c1',
  dateOfBirth: '1999-05-20',
  gender: 'FEMALE',
  teach: ['s1', 's2'],
  learn: [],
  interests: ['i1'],
  prompts: [{ questionId: 'q1', answer: 'Pizza' }],
};

describe('diffDraft', () => {
  it('reports nothing for an untouched form', () => {
    expect(diffDraft(base, { ...base })).toMatchObject({
      any: false,
      profile: {},
      skills: null,
      interests: null,
      prompts: null,
    });
  });

  it('sends a corrected name, and not one that only differs in spaces', () => {
    expect(diffDraft(base, { ...base, displayName: ' Sana  Khan ' }).any).toBe(false);
    expect(diffDraft(base, { ...base, displayName: 'Sana  K.' }).profile).toEqual({
      displayName: 'Sana K.',
    });
  });

  it('sends only the fields that changed, trimmed, with empty text as null', () => {
    const changes = diffDraft(base, {
      ...base,
      bio: '  New bio ',
      university: 'BZU',
      workplace: '   ',
    });
    expect(changes.profile).toEqual({ bio: 'New bio', university: 'BZU' });
    const cleared = diffDraft(base, { ...base, bio: '' });
    expect(cleared.profile).toEqual({ bio: null });
  });

  it('sets birthday and gender only when they were empty (they lock afterwards)', () => {
    const locked = diffDraft(base, { ...base, dateOfBirth: '2000-01-01', gender: 'MALE' });
    expect(locked.profile).toEqual({});
    const empty: Draft = { ...base, dateOfBirth: '', gender: null };
    const set = diffDraft(empty, { ...empty, dateOfBirth: '1998-02-03', gender: 'OTHER' });
    expect(set.profile).toEqual({ dateOfBirth: '1998-02-03', gender: 'OTHER' });
  });

  it('detects list changes, including order', () => {
    expect(diffDraft(base, { ...base, teach: ['s2', 's1'] }).skills).toEqual({
      teach: ['s2', 's1'],
      learn: [],
    });
    expect(diffDraft(base, { ...base, interests: [] }).interests).toEqual([]);
  });

  it('ignores blank prompt answers and trims the rest', () => {
    expect(
      diffDraft(base, {
        ...base,
        prompts: [
          { questionId: 'q1', answer: 'Pizza' },
          { questionId: 'q2', answer: '   ' },
        ],
      }).prompts,
    ).toBeNull();
    expect(
      diffDraft(base, { ...base, prompts: [{ questionId: 'q1', answer: ' Biryani ' }] }).prompts,
    ).toEqual([{ questionId: 'q1', answer: 'Biryani' }]);
  });

  it('changing the city counts as a change', () => {
    expect(diffDraft(base, { ...base, cityId: 'c2' })).toMatchObject({
      any: true,
      profile: { cityId: 'c2' },
    });
  });
});
