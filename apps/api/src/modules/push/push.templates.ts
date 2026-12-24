import type { GameType } from '../../generated/prisma/client.js';

type Words = { en: string; ar: string };

/** Which switch in Settings governs a notification. Null = always sent (about the account). */
export type PushCategory =
  'messages' | 'allMention' | 'connections' | 'communities' | 'events' | 'games' | 'discovery';

const GAME_NAMES: Record<GameType, Words> = {
  EIGHT_BALL_POOL: { en: '8-Ball Pool', ar: 'بلياردو' },
  CONNECT_FOUR: { en: 'Four in a Row', ar: 'أربعة على خط' },
  SCRABBLE: { en: 'Word Tiles', ar: 'مربعات الكلمات' },
  SEQUENCE: { en: 'Five in a Row', ar: 'خمسة على خط' },
  LUDO: { en: 'Ludo', ar: 'لودو' },
  HANGMAN: { en: 'Hangman', ar: 'الرجل المشنوق' },
  DRAW_AND_GUESS: { en: 'Draw & Guess', ar: 'ارسم وخمّن' },
  BULLSEYE: { en: 'Bullseye', ar: 'في المنتصف' },
  DOTS_AND_BOXES: { en: 'Dots and Boxes', ar: 'نقاط ومربعات' },
  KNOCKOUT: { en: 'Knockout', ar: 'الإقصاء' },
  CHESS: { en: 'Chess', ar: 'شطرنج' },
  TRIVIA_NIGHT: { en: 'Trivia Night', ar: 'ليلة المعلومات' },
  HOT_TAKES: { en: 'Hot Takes', ar: 'آراء جريئة' },
};
export const gameName = (type: GameType, language: string): string =>
  GAME_NAMES[type][language.startsWith('ar') ? 'ar' : 'en'];

export function categoryOf(type: string): PushCategory | null {
  if (type.startsWith('connection_') || type === 'meet_match') return 'connections';
  if (type.startsWith('meet_')) return 'discovery';
  // An answer to something I wrote: the switch is called "Messages and replies".
  if (/^(post|plan)_(comment|reply)/.test(type)) return 'messages';
  if (type.startsWith('circle_') || type.startsWith('chat_')) return 'communities';
  // Who is coming to my plan is an RSVP; a friend's new plan is a suggestion.
  if (type.startsWith('event_') || type.startsWith('plan_')) return 'events';
  // Campaigns, the weekly recap and a friend's new plan are suggestions.
  if (['friend_plan', 'campaign', 'weekly_recap'].includes(type)) return 'discovery';
  return null;
}

/** Short lines for the lock screen; the app shows the full wording once opened. */
const TEXT: Record<string, Words> = {
  connection_request: { en: '{person} wants to connect', ar: '{person} يريد التواصل معك' },
  connection_accepted: { en: '{person} accepted your request', ar: '{person} قبل طلبك' },
  circle_join_request: {
    en: '{person} wants to join {name}',
    ar: '{person} يريد الانضمام إلى {name}',
  },
  circle_request_accepted: { en: 'You are in {name}', ar: 'انضممت إلى {name}' },
  circle_admin: { en: 'You now help run {name}', ar: 'أصبحت تساعد في إدارة {name}' },
  circle_invite: { en: '{person} invited you to {name}', ar: '{person} دعاك إلى {name}' },
  post_comment: { en: '{person} commented on your post', ar: '{person} علّق على منشورك' },
  post_reply: { en: '{person} replied to your comment', ar: '{person} رد على تعليقك' },
  plan_comment: { en: '{person} commented on {name}', ar: '{person} علّق على {name}' },
  plan_reply: { en: '{person} replied to your comment', ar: '{person} رد على تعليقك' },
  plan_tag_accepted: { en: '{person} is coming with you', ar: '{person} سيأتي معك' },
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
  event_compliment: {
    en: 'Someone from an event paid you a compliment',
    ar: 'أحدهم من فعالية حضرتها أثنى عليك',
  },
  event_changed: { en: '{name} has a new time or place', ar: 'تغيّر موعد أو مكان {name}' },
  event_cancelled: { en: '{name} was cancelled', ar: 'أُلغيت {name}' },
  meet_match: { en: 'You and {person} matched', ar: 'تطابقت أنت و{person}' },
  meet_like: { en: 'Someone liked you on Meet', ar: 'أعجب بك أحدهم في Meet' },
  chat_group_added: { en: '{person} added you to {name}', ar: '{person} أضافك إلى {name}' },
  chat_small_group: { en: 'You are in a new small group', ar: 'أنت في مجموعة صغيرة جديدة' },
  call_incoming: { en: 'Calling you…', ar: 'يتصل بك…' },
  call_missed: { en: 'Missed call', ar: 'مكالمة فائتة' },
  game_challenge: { en: '{person} challenged you to {name}', ar: '{person} يتحداك في {name}' },
  game_lobby: { en: '{person} opened {name}. Join in!', ar: '{person} فتح {name}. انضم!' },
  game_accepted: { en: '{person} accepted. {name} has begun.', ar: '{person} قبل. بدأت {name}.' },
  game_your_turn: { en: 'Your turn in {name}', ar: 'دورك في {name}' },
  listing_approved: { en: '{name} is now for sale', ar: '{name} معروض للبيع الآن' },
  listing_rejected: { en: '{name} was not approved', ar: 'لم تتم الموافقة على {name}' },
  weekly_recap: { en: 'Your week in the city is ready', ar: 'ملخص أسبوعك في المدينة جاهز' },
  profile_approved: { en: 'Your profile was approved', ar: 'تمت الموافقة على ملفك' },
  badge_social_starter: { en: 'You earned a new badge', ar: 'حصلت على شارة جديدة' },
  photo_verified: { en: 'Your photo is verified', ar: 'تم توثيق صورتك' },
  photo_verification_rejected: {
    en: 'Your photo could not be verified',
    ar: 'تعذر توثيق صورتك',
  },
  account_warning: { en: 'A warning about your account', ar: 'تحذير بشأن حسابك' },
  account_muted: { en: 'You cannot post for now', ar: 'لا يمكنك النشر مؤقتًا' },
};

const FALLBACK: Words = { en: 'You have a new notification', ar: 'لديك إشعار جديد' };

export function pushText(type: string, data: Record<string, unknown>, language: string): string {
  const words = TEXT[type] ?? FALLBACK;
  const line = language.startsWith('ar') ? words.ar : words.en;
  return line.replace(/\{(\w+)\}/g, (_, key: string) =>
    typeof data[key] === 'string' ? (data[key] as string) : '',
  );
}
