import { type MailMessage, pickLanguage } from '../../infrastructure/mail/mailer.js';

type Content = Pick<MailMessage, 'subject' | 'text'>;

export function verificationEmail(language: string, name: string, code: string): Content {
  return pickLanguage<Content>(language, {
    en: {
      subject: 'Your Gatherly verification code',
      text: `Hi ${name},\n\nYour verification code is ${code}. It expires in 15 minutes.\n\nIf you did not create an account, you can ignore this email.`,
    },
    ar: {
      subject: 'رمز التحقق الخاص بك في Gatherly',
      text: `مرحبًا ${name}،\n\nرمز التحقق الخاص بك هو ${code}. تنتهي صلاحيته خلال 15 دقيقة.\n\nإذا لم تنشئ حسابًا، يمكنك تجاهل هذه الرسالة.`,
    },
  });
}

export function passwordResetEmail(language: string, name: string, code: string): Content {
  return pickLanguage<Content>(language, {
    en: {
      subject: 'Reset your Gatherly password',
      text: `Hi ${name},\n\nYour password reset code is ${code}. It expires in 15 minutes.\n\nIf you did not ask for this, ignore this email: your password has not changed.`,
    },
    ar: {
      subject: 'إعادة تعيين كلمة المرور في Gatherly',
      text: `مرحبًا ${name}،\n\nرمز إعادة تعيين كلمة المرور هو ${code}. تنتهي صلاحيته خلال 15 دقيقة.\n\nإذا لم تطلب ذلك، تجاهل هذه الرسالة؛ لم تتغير كلمة المرور.`,
    },
  });
}
