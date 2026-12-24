import { type MailMessage, pickLanguage } from '../../infrastructure/mail/mailer.js';

type Content = Pick<MailMessage, 'subject' | 'text'>;

export interface DigestEvent {
  title: string;
  areaText: string;
  startsAt: Date;
}

export function upcomingEventsEmail(
  language: string,
  input: {
    name: string;
    city: { name: string; nameAr: string | null };
    events: DigestEvent[];
    timeZone: string;
  },
): Content {
  const lines = (locale: string) => {
    const when = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: input.timeZone,
    });
    return input.events
      .map((e) => `• ${e.title}\n  ${when.format(e.startsAt)} · ${e.areaText}`)
      .join('\n\n');
  };
  const cityAr = input.city.nameAr ?? input.city.name;
  return pickLanguage<() => Content>(language, {
    en: () => ({
      subject: `Coming up in ${input.city.name}`,
      text: `Hi ${input.name},\n\nThese events are coming up in ${input.city.name}:\n\n${lines('en-US')}\n\nOpen Gatherly to take a seat.\n\nYou can switch these emails off in Settings, under Email.`,
    }),
    ar: () => ({
      subject: `فعاليات قادمة في ${cityAr}`,
      text: `مرحبًا ${input.name}،\n\nهذه فعاليات قادمة في ${cityAr}:\n\n${lines('ar')}\n\nافتح Gatherly لحجز مقعدك.\n\nيمكنك إيقاف هذه الرسائل من الإعدادات، قسم البريد الإلكتروني.`,
    }),
  })();
}
