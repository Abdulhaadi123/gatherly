import { type MailMessage, pickLanguage } from '../../infrastructure/mail/mailer.js';

type Content = Pick<MailMessage, 'subject' | 'text'>;

/** What someone did under a plan: asked to join it, or wrote a comment. */
export type PlanReplyKind = 'join' | 'comment';

export function planReplyEmail(
  language: string,
  input: { kind: PlanReplyKind; name: string; person: string; plan: string },
): Content {
  const { kind, name, person, plan } = input;
  const what = {
    en: {
      join: `${person} would like to join your plan "${plan}".`,
      comment: `${person} wrote a comment on your plan "${plan}".`,
    },
    ar: {
      join: `يرغب ${person} في الانضمام إلى خطتك "${plan}".`,
      comment: `كتب ${person} تعليقًا على خطتك "${plan}".`,
    },
  };
  return pickLanguage<Content>(language, {
    en: {
      subject: `${person} replied to your plan`,
      text: `Hi ${name},\n\n${what.en[kind]} Open Gatherly to answer.\n\nYou can switch these emails off in Settings, under Email.`,
    },
    ar: {
      subject: `${person} رد على خطتك`,
      text: `مرحبًا ${name}،\n\n${what.ar[kind]} افتح Gatherly للرد.\n\nيمكنك إيقاف هذه الرسائل من الإعدادات، قسم البريد الإلكتروني.`,
    },
  });
}
