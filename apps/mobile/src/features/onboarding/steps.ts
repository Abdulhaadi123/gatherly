import { validateBirthday, validateDisplayName } from '@/features/auth/validation';
import type { Draft } from '@/features/profile/edit-form';

/** The five sign-up steps, in order. */
export const STEP = { name: 0, teach: 1, learn: 2, location: 3, photo: 4 } as const;
export const STEP_COUNT = 5;
export const MAX_SKILLS = 5;

/**
 * Why a step cannot be left yet, as an i18n key, or null when it is fine. Skills are optional; a
 * birthday, gender, city and photo are not (the server checks the same four again).
 */
export function stepError(
  step: number,
  draft: Draft,
  hasPhoto: boolean,
  now: Date = new Date(),
): string | null {
  switch (step) {
    case STEP.name:
      if (validateDisplayName(draft.displayName)) return validateDisplayName(draft.displayName);
      if (!draft.dateOfBirth) return 'onboarding.birthdayRequired';
      if (!draft.gender) return 'onboarding.genderRequired';
      return validateBirthday(draft.dateOfBirth, now);
    case STEP.location:
      return draft.cityId ? null : 'onboarding.cityRequired';
    case STEP.photo:
      return hasPhoto ? null : 'onboarding.photoRequired';
    default:
      return null;
  }
}

/** The earliest step that still has a problem, or null when the profile can be sent for review. */
export function firstInvalidStep(
  draft: Draft,
  hasPhoto: boolean,
  now: Date = new Date(),
): number | null {
  for (let step = 0; step < STEP_COUNT; step += 1) {
    if (stepError(step, draft, hasPhoto, now)) return step;
  }
  return null;
}

/** Maps the server's list of missing things ("city", "photo"...) to the step that fixes the first of them. */
export function stepForMissing(missing: readonly string[]): number {
  if (missing.includes('dateOfBirth') || missing.includes('gender')) return STEP.name;
  if (missing.includes('city')) return STEP.location;
  if (missing.includes('photo')) return STEP.photo;
  return STEP.name;
}

/** Adds or removes a skill, never going over the limit. */
export function toggleSkill(selected: string[], id: string, max: number = MAX_SKILLS): string[] {
  if (selected.includes(id)) return selected.filter((s) => s !== id);
  return selected.length >= max ? selected : [...selected, id];
}

/**
 * The skills to show as chips: the first few suggestions (plus anything already chosen), or every
 * match while searching or after "Show more skills".
 */
export function visibleSkills<T extends { id: string; name: string }>(
  all: readonly T[],
  selected: readonly string[],
  options: { query: string; expanded: boolean; suggested?: number },
): T[] {
  const query = options.query.trim().toLowerCase();
  if (query) return all.filter((s) => s.name.toLowerCase().includes(query));
  if (options.expanded) return [...all];
  const suggested = options.suggested ?? 8;
  return all.filter((s, i) => i < suggested || selected.includes(s.id));
}
