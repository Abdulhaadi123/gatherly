export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Port for sending email. Business code depends on this class only, so the provider
 * (SMTP, SES, SendGrid...) can change without touching a single feature.
 */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}

export type MailLanguage = 'en' | 'ar';

/** Picks the text for the user's language, falling back to English. */
export function pickLanguage<T>(language: string, texts: Record<MailLanguage, T>): T {
  return language === 'ar' ? texts.ar : texts.en;
}
