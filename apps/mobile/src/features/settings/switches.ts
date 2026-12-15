import type { Settings } from '@/features/profile/queries';

/** Keys of `Settings` that are on/off switches. */
export type BoolKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

/** Every switch in one list, so the Settings screen is data, not 20 copies of the same JSX. */
export const NOTIFICATION_SWITCHES: BoolKey[] = [
  'pushMessages',
  'pushAllMention',
  'pushConnections',
  'pushCommunities',
  'pushEvents',
  'pushGames',
  'pushDiscovery',
];
export const EMAIL_SWITCHES: BoolKey[] = ['emailUpcomingEvents', 'emailPlanReplies'];
export const PRIVACY_SWITCHES: BoolKey[] = [
  'showOnMeet',
  'smallGroupActivities',
  'readReceipts',
  'showActiveStatus',
  'activityToFriends',
  'weeklyRecap',
];
