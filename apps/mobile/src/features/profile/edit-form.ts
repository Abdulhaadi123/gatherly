import type { Me, ProfileUpdate } from './queries';

/** What the edit screen is editing. Text fields are plain strings so inputs stay simple. */
export interface Draft {
  /** Can be changed only during sign-up; afterwards a moderator does it. */
  displayName: string;
  bio: string;
  university: string;
  workplace: string;
  cityId: string | null;
  dateOfBirth: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  teach: string[];
  learn: string[];
  interests: string[];
  prompts: { questionId: string; answer: string }[];
}

export function draftFromMe(me: Me): Draft {
  return {
    displayName: me.displayName,
    bio: me.bio ?? '',
    university: me.university ?? '',
    workplace: me.workplace ?? '',
    cityId: me.city?.id ?? null,
    dateOfBirth: me.dateOfBirth ?? '',
    gender: me.gender,
    teach: me.teach.map((s) => s.id),
    learn: me.learn.map((s) => s.id),
    interests: me.interests.map((i) => i.id),
    prompts: me.prompts.map((p) => ({ questionId: p.questionId, answer: p.answer })),
  };
}

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
const samePrompts = (a: Draft['prompts'], b: Draft['prompts']) =>
  a.length === b.length &&
  a.every((p, i) => p.questionId === b[i]?.questionId && p.answer.trim() === b[i]?.answer.trim());

export interface Changes {
  profile: ProfileUpdate;
  skills: { teach: string[]; learn: string[] } | null;
  interests: string[] | null;
  prompts: Draft['prompts'] | null;
  any: boolean;
}

/** Only what actually changed is sent, so saving is quick and never overwrites untouched fields. */
export function diffDraft(original: Draft, draft: Draft): Changes {
  const profile: ProfileUpdate = {};
  const text = (key: 'bio' | 'university' | 'workplace') => {
    if (draft[key].trim() !== original[key].trim())
      profile[key] = draft[key].trim() === '' ? null : draft[key].trim();
  };
  const name = draft.displayName.trim().replace(/\s+/g, ' ');
  if (name !== original.displayName) profile.displayName = name;
  text('bio');
  text('university');
  text('workplace');
  if (draft.cityId !== original.cityId) profile.cityId = draft.cityId;
  // Birthday and gender can be set once; they are only sent when they were empty before.
  if (!original.dateOfBirth && draft.dateOfBirth.trim())
    profile.dateOfBirth = draft.dateOfBirth.trim();
  if (!original.gender && draft.gender) profile.gender = draft.gender;

  const skills =
    sameList(original.teach, draft.teach) && sameList(original.learn, draft.learn)
      ? null
      : { teach: draft.teach, learn: draft.learn };
  const interests = sameList(original.interests, draft.interests) ? null : draft.interests;
  const prompts = samePrompts(
    original.prompts,
    draft.prompts.filter((p) => p.answer.trim() !== ''),
  )
    ? null
    : draft.prompts
        .filter((p) => p.answer.trim() !== '')
        .map((p) => ({ ...p, answer: p.answer.trim() }));

  return {
    profile,
    skills,
    interests,
    prompts,
    any: Object.keys(profile).length > 0 || !!skills || !!interests || !!prompts,
  };
}
