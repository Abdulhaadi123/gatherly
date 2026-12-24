import { Alert } from 'react-native';
import { errorKey } from '@/features/auth/errors';
import { i18n } from '@/i18n';

/** A message with an OK button. It is the body, not the title: Android cuts a title after two lines. */
export const say = (message: string): void => Alert.alert('', message);

/** Says what went wrong, in the person's language. */
export const sayError = (error: unknown): void => say(i18n.t(errorKey(error)));
