export type NotificationTag =
  'circle' | 'plan' | 'post' | 'event' | 'chat' | 'thrift' | 'news' | 'connection' | 'account';

/** The small label on a notification that says what it is about. */
export function tagOfNotification(type: string): NotificationTag {
  if (type.startsWith('circle_')) return 'circle';
  if (type.startsWith('plan_') || type === 'friend_plan') return 'plan';
  if (type.startsWith('post_')) return 'post';
  if (type.startsWith('event_')) return 'event';
  if (/^(chat|call|game)_/.test(type)) return 'chat';
  if (type.startsWith('listing_')) return 'thrift';
  if (type === 'weekly_recap' || type === 'campaign') return 'news';
  if (type.startsWith('connection_') || type.startsWith('meet_')) return 'connection';
  return 'account';
}

/** Good news is green, words from the team are quiet, everything else has the app's own colour. */
export function toneOfNotification(type: string, tag: NotificationTag): 'usual' | 'good' | 'quiet' {
  if (/(_approved|_accepted|_verified|_confirmed)$/.test(type) || type === 'meet_match')
    return 'good';
  return tag === 'account' || tag === 'news' ? 'quiet' : 'usual';
}
