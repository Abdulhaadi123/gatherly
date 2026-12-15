export type CompletionStep =
  | 'add_photo'
  | 'add_bio'
  | 'add_city'
  | 'add_birthday'
  | 'add_learn'
  | 'add_teach'
  | 'add_prompt'
  | 'add_work'
  | 'add_interests';

export interface CompletionInput {
  hasMainPhoto: boolean;
  bio: string | null;
  cityId: string | null;
  dateOfBirth: Date | null;
  teachCount: number;
  learnCount: number;
  promptCount: number;
  university: string | null;
  workplace: string | null;
  interestCount: number;
}

interface Rule {
  step: CompletionStep;
  weight: number;
  done: (input: CompletionInput) => boolean;
}

/** Order here is the order of "Next: ..." suggestions. Weights add up to 100. */
const RULES: Rule[] = [
  { step: 'add_photo', weight: 25, done: (i) => i.hasMainPhoto },
  { step: 'add_city', weight: 10, done: (i) => i.cityId !== null },
  { step: 'add_birthday', weight: 10, done: (i) => i.dateOfBirth !== null },
  { step: 'add_learn', weight: 10, done: (i) => i.learnCount > 0 },
  { step: 'add_teach', weight: 10, done: (i) => i.teachCount > 0 },
  { step: 'add_bio', weight: 15, done: (i) => (i.bio ?? '').trim().length > 0 },
  { step: 'add_prompt', weight: 10, done: (i) => i.promptCount > 0 },
  {
    step: 'add_work',
    weight: 5,
    done: (i) => Boolean(i.university?.trim() || i.workplace?.trim()),
  },
  { step: 'add_interests', weight: 5, done: (i) => i.interestCount > 0 },
];

/** How complete a profile is (0-100) and the single most useful thing to add next. */
export function computeCompletion(input: CompletionInput): {
  percent: number;
  nextStep: CompletionStep | null;
} {
  let percent = 0;
  let nextStep: CompletionStep | null = null;
  for (const rule of RULES) {
    if (rule.done(input)) percent += rule.weight;
    else nextStep ??= rule.step;
  }
  return { percent, nextStep };
}
