/** Which switch in Settings governs a notification. Null = always sent (about the account). */
export type PushCategory =
  'messages' | 'allMention' | 'connections' | 'communities' | 'events' | 'discovery';

export function categoryOf(type: string): PushCategory | null {
  if (type.startsWith('connection_')) return 'connections';
  if (type.startsWith('circle_') || type.startsWith('post_') || type.startsWith('chat_'))
    return 'communities';
  if (type.startsWith('event_')) return 'events';
  if (type.startsWith('plan_') || type === 'friend_plan') return 'discovery';
  return null;
}

type Words = { en: string; ar: string };

/** Short lines for the lock screen; the app shows the full wording once opened. */
const TEXT: Record<string, Words> = {
  connection_request: { en: '{person} wants to connect', ar: '{person} يريد التواصل معك' },
  connection_accepted: { en: '{person} accepted your request', ar: '{person} قبل طلبك' },
  circle_join_request: {
    en: '{person} wants to join {name}',
    ar: '{person} يريد الانضمام إلى {name}',
  },
  circle_request_accepted: { en: 'You are in {name}', ar: 'انضممت إلى {name}' },
  circle_invite: { en: '{person} invited you to {name}', ar: '{person} دعاك إلى {name}' },
  post_comment: { en: '{person} commented on your post', ar: '{person} علّق على منشورك' },
  post_reply: { en: '{person} replied to your comment', ar: '{person} رد على تعليقك' },
  plan_join_request: {
    en: '{person} wants to join {name}',
    ar: '{person} يريد الانضمام إلى {name}',
  },
  plan_request_accepted: { en: 'You are in: {name}', ar: 'تم قبولك: {name}' },
  plan_tagged: { en: '{person} added you to a plan', ar: '{person} أضافك إلى خطة' },
  friend_plan: { en: '{person} made a plan for friends', ar: '{person} أنشأ خطة للأصدقاء' },
  event_invite: { en: '{person} invited you to {name}', ar: '{person} دعاك إلى {name}' },
  event_cohost_invite: {
    en: '{person} asks you to co-host {name}',
    ar: '{person} يدعوك لاستضافة {name}',
  },
  event_join_request: { en: '{person} wants to come to {name}', ar: '{person} يريد حضور {name}' },
  event_approved_pay: {
    en: 'You are in for {name}. Pay to confirm.',
    ar: 'قُبلت في {name}. ادفع للتأكيد.',
  },
  event_confirmed: { en: 'Your seat for {name} is confirmed', ar: 'تأكد مقعدك في {name}' },
  event_payment_rejected: { en: 'Check your payment for {name}', ar: 'راجع دفعتك لـ {name}' },
  event_refund_approved: {
    en: 'Your refund for {name} was approved',
    ar: 'تمت الموافقة على استرداد {name}',
  },
  event_refund_rejected: {
    en: 'Your refund for {name} was not approved',
    ar: 'لم تتم الموافقة على استرداد {name}',
  },
  event_refund_sent: {
    en: 'Your refund for {name} has been sent',
    ar: 'تم إرسال المبلغ المسترد عن {name}',
  },
  event_changed: { en: '{name} has a new time or place', ar: 'تغيّر موعد أو مكان {name}' },
  event_cancelled: { en: '{name} was cancelled', ar: 'أُلغيت {name}' },
  chat_group_added: { en: '{person} added you to {name}', ar: '{person} أضافك إلى {name}' },
  profile_approved: { en: 'Your profile was approved', ar: 'تمت الموافقة على ملفك' },
};

const FALLBACK: Words = { en: 'You have a new notification', ar: 'لديك إشعار جديد' };

export function pushText(type: string, data: Record<string, unknown>, language: string): string {
  const words = TEXT[type] ?? FALLBACK;
  const line = language.startsWith('ar') ? words.ar : words.en;
  return line.replace(/\{(\w+)\}/g, (_, key: string) =>
    typeof data[key] === 'string' ? (data[key] as string) : '',
  );
}
