import type { Picture } from '@/features/media/upload';
/** The plan wizard's rules, with no React: the activities, the days on offer and what may be posted. */
import type Ionicons from '@expo/vector-icons/Ionicons';

export const MAIN_ACTIVITIES = ['coffee', 'food', 'sports', 'games', 'walk', 'custom'] as const;
export const MORE_ACTIVITIES = [
  'cinema',
  'work_study',
  'badminton',
  'padel',
  'cricket',
  'football',
  'gym',
  'book_club',
] as const;
export const ACTIVITIES = [...MAIN_ACTIVITIES, ...MORE_ACTIVITIES];
export type Activity = (typeof ACTIVITIES)[number];

export const SKILL_MODES = ['TEACH', 'LEARN', 'PRACTICE'] as const;
export type SkillMode = (typeof SKILL_MODES)[number];

type IconName = keyof typeof Ionicons.glyphMap;

export const ACTIVITY_ICON: Record<Activity, IconName> = {
  coffee: 'cafe-outline',
  food: 'restaurant-outline',
  sports: 'basketball-outline',
  games: 'dice-outline',
  walk: 'walk-outline',
  custom: 'sparkles-outline',
  cinema: 'film-outline',
  work_study: 'laptop-outline',
  badminton: 'tennisball-outline',
  padel: 'tennisball-outline',
  cricket: 'baseball-outline',
  football: 'football-outline',
  gym: 'barbell-outline',
  book_club: 'book-outline',
};

export const MAX_TITLE_LENGTH = 200;
export const MAX_FRIENDS_COUNT = 10;
export const STEP_COUNT = 3;

export interface PlanDraft {
  kind: 'REGULAR' | 'SKILL_EXCHANGE';
  activity: Activity | null;
  activityCustom: string;
  skillId: string | null;
  skillMode: SkillMode | null;
  title: string;
  cover: Picture | null;
  friendsCount: number;
  taggedFriendIds: string[];
  friendsOnly: boolean;
  firstTimersWelcome: boolean;
  day: string | null;
  area: string;
}

export function emptyDraft(overrides: Partial<PlanDraft> = {}): PlanDraft {
  return {
    kind: 'REGULAR',
    activity: null,
    activityCustom: '',
    skillId: null,
    skillMode: null,
    title: '',
    cover: null,
    friendsCount: 0,
    taggedFriendIds: [],
    friendsOnly: false,
    firstTimersWelcome: false,
    day: null,
    area: '',
    ...overrides,
  };
}

/** Why a step cannot be left yet, as an i18n key, or null. The server checks the same rules again. */
export function stepError(step: number, draft: PlanDraft): string | null {
  if (step === 0) {
    if (draft.kind === 'SKILL_EXCHANGE') {
      if (!draft.skillMode) return 'plans.create.modeRequired';
      return draft.skillId ? null : 'plans.create.skillRequired';
    }
    if (!draft.activity) return 'plans.create.activityRequired';
    if (draft.activity === 'custom' && !draft.activityCustom.trim())
      return 'plans.create.customRequired';
    return null;
  }
  if (step === 1) return draft.title.trim().length >= 3 ? null : 'plans.create.titleRequired';
  return null;
}

/** The earliest step that still has a problem, or null when the plan can be posted. */
export function firstInvalidStep(draft: PlanDraft): number | null {
  for (let step = 0; step < STEP_COUNT; step += 1) if (stepError(step, draft)) return step;
  return null;
}

const two = (n: number) => String(n).padStart(2, '0');

/** Today and the next six days on the phone's own calendar, as YYYY-MM-DD. */
export function dayOptions(now: Date): string[] {
  return Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  });
}

/** A YYYY-MM-DD day as a local date (parsing the string directly would read it as UTC). */
export function parseDay(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/** The request body for a finished draft, without the cover (that is uploaded first). */
export function toRequest(draft: PlanDraft, circleId: string | undefined, coverKey?: string) {
  const common = {
    title: draft.title.trim(),
    coverKey,
    friendsCount: draft.friendsCount,
    taggedFriendIds: draft.taggedFriendIds,
    friendsOnly: circleId ? false : draft.friendsOnly,
    firstTimersWelcome: draft.firstTimersWelcome,
    day: draft.day ?? undefined,
    area: draft.area.trim() || undefined,
    circleId,
  };
  if (draft.kind === 'SKILL_EXCHANGE')
    return {
      kind: 'SKILL_EXCHANGE' as const,
      skillId: draft.skillId!,
      skillMode: draft.skillMode!,
      ...common,
    };
  return {
    kind: 'REGULAR' as const,
    activity: draft.activity!,
    activityCustom: draft.activity === 'custom' ? draft.activityCustom.trim() : undefined,
    ...common,
  };
}

/** What the progress of this week is worth saying: what is missing, or that the badge is there. */
export type ProgressNote = 'missing' | 'earned';
interface Progress {
  weekStart: string;
  started: number;
  goal: number;
  earned: boolean;
}

/** Changes when there is something new to say: another week, or another plan. */
export const progressMark = ({ weekStart, started }: Progress): string => `${weekStart}:${started}`;

/** Said the first time in a week and after every step, not each time the deck is opened. */
export function progressNote(progress: Progress, seen: string | null): ProgressNote | null {
  if (progressMark(progress) === seen) return null;
  if (progress.started >= progress.goal) return 'earned';
  return progress.earned ? null : 'missing';
}

/**
 * The title to show on the details step: the person's own words if they typed any, otherwise a
 * starting point for the chosen activity (replaced when they go back and choose another).
 */
export function titleFor(draft: PlanDraft, suggest: (activity: Activity) => string): string {
  const own = draft.title.trim();
  const offered = ACTIVITIES.filter((a) => a !== 'custom').map(suggest);
  if (own && !offered.includes(own)) return draft.title;
  if (draft.kind !== 'REGULAR' || !draft.activity || draft.activity === 'custom') return '';
  return suggest(draft.activity);
}
