import { describe, expect, it } from 'vitest';
import {
  type CircleDraft,
  countWords,
  emptyDraft,
  firstInvalidStep,
  stepError,
} from './create-circle';

const complete = (): CircleDraft => ({
  name: 'Karachi Coders',
  description: 'A friendly place to meet and build things together.',
  category: 'TECHNOLOGY',
  skillChoice: null,
  cover: { uri: 'file:///c.jpg', name: 'c.jpg', mimeType: 'image/jpeg', sizeBytes: 1000 },
  showCreator: true,
});

describe('create circle steps', () => {
  it('counts words the way the server does', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  one   two\nthree ')).toBe(3);
  });

  it('step 1 needs a name of 3 to 26 characters and a description of up to 45 words', () => {
    const draft = complete();
    expect(stepError(0, draft)).toBeNull();
    expect(stepError(0, { ...draft, name: 'ab' })).toBe('circles.create.nameRequired');
    expect(stepError(0, { ...draft, name: '   ' })).toBe('circles.create.nameRequired');
    expect(stepError(0, { ...draft, name: 'x'.repeat(27) })).toBe('circles.create.nameTooLong');
    expect(stepError(0, { ...draft, name: 'x'.repeat(26) })).toBeNull();
    expect(stepError(0, { ...draft, description: ' ' })).toBe('circles.create.descriptionRequired');
    expect(stepError(0, { ...draft, description: Array(46).fill('w').join(' ') })).toBe(
      'circles.create.descriptionTooLong',
    );
    expect(stepError(0, { ...draft, description: Array(45).fill('w').join(' ') })).toBeNull();
  });

  it('ignores extra spaces when measuring the name', () => {
    expect(
      stepError(0, { ...complete(), name: ` ${'a'.repeat(13)}   ${'b'.repeat(12)} ` }),
    ).toBeNull();
  });

  it('step 2 needs a category and an explicit skill choice ("no specific skill" counts)', () => {
    const draft = complete();
    expect(stepError(1, draft)).toBeNull();
    expect(stepError(1, { ...draft, skillChoice: 'skill-1' })).toBeNull();
    expect(stepError(1, { ...draft, category: null })).toBe('circles.create.categoryRequired');
    expect(stepError(1, { ...draft, skillChoice: undefined })).toBe('circles.create.skillRequired');
  });

  it('step 3 needs a cover picture', () => {
    expect(stepError(2, complete())).toBeNull();
    expect(stepError(2, { ...complete(), cover: null })).toBe('circles.create.coverRequired');
  });

  it('finds the first step with a problem', () => {
    expect(firstInvalidStep(complete())).toBeNull();
    expect(firstInvalidStep(emptyDraft())).toBe(0);
    expect(firstInvalidStep({ ...complete(), skillChoice: undefined })).toBe(1);
    expect(firstInvalidStep({ ...complete(), cover: null })).toBe(2);
  });
});
