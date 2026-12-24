import type { CircleCategory } from './categories';
import type { Picture } from '@/features/media/upload';
import { differences } from '@/lib/differences';

export const MAX_NAME_LENGTH = 26;
export const MIN_NAME_LENGTH = 3;
export const MAX_DESCRIPTION_WORDS = 45;
export const STEP_COUNT = 3;

/** What the person has filled in so far. `skillChoice` is undefined until they choose (null = no specific skill). */
export interface CircleDraft {
  name: string;
  description: string;
  category: CircleCategory | null;
  skillChoice: string | null | undefined;
  cover: Picture | null;
  showCreator: boolean;
}

export const emptyDraft = (): CircleDraft => ({
  name: '',
  description: '',
  category: null,
  skillChoice: undefined,
  cover: null,
  showCreator: true,
});

export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Why this cannot be what a circle says about itself, as an i18n key, or null. */
export function descriptionProblem(description: string): string | null {
  if (!description.trim()) return 'circles.create.descriptionRequired';
  return countWords(description) > MAX_DESCRIPTION_WORDS
    ? 'circles.create.descriptionTooLong'
    : null;
}

/** Why a step cannot be left yet, as an i18n key, or null. The server checks the same rules again. */
export function stepError(step: number, draft: CircleDraft): string | null {
  switch (step) {
    case 0: {
      const name = draft.name.trim().replace(/\s+/g, ' ');
      if (name.length < MIN_NAME_LENGTH) return 'circles.create.nameRequired';
      if (name.length > MAX_NAME_LENGTH) return 'circles.create.nameTooLong';
      return descriptionProblem(draft.description);
    }
    case 1:
      if (!draft.category) return 'circles.create.categoryRequired';
      if (draft.skillChoice === undefined) return 'circles.create.skillRequired';
      return null;
    case 2:
      return draft.cover ? null : 'circles.create.coverRequired';
    default:
      return null;
  }
}

/** The earliest step that still has a problem, or null when the circle can be submitted. */
export function firstInvalidStep(draft: CircleDraft): number | null {
  for (let step = 0; step < STEP_COUNT; step += 1) if (stepError(step, draft)) return step;
  return null;
}

// ── Running one ──────────────────────────────────────────────────────────────────────
/** What can be changed about a circle, besides its picture. */
export interface CircleWords {
  description: string;
  category: CircleCategory;
  skillId: string | null;
  requiresApproval: boolean;
  showCreator: boolean;
}

/** Only what is different, so two people who run a circle do not undo each other's changes. */
export const circleChanges = (before: CircleWords, after: CircleWords): Partial<CircleWords> =>
  differences(before, { ...after, description: after.description.trim() });

/** Does somebody with this standing run the circle, or help run it? */
export const runsCircle = (myStatus: string | undefined) =>
  myStatus === 'owner' || myStatus === 'admin';

/** The owner may act on everybody else; those who help, on plain members only. */
export const mayManage = (myStatus: string | undefined, role: 'MEMBER' | 'ADMIN' | 'OWNER') =>
  role !== 'OWNER' && (myStatus === 'owner' || (myStatus === 'admin' && role === 'MEMBER'));
