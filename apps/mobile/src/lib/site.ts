import { Linking } from 'react-native';

/** The public website (`site/` in the repository). Until it is online, mentions of it are plain text. */
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL;

export type SitePage = 'terms' | 'privacy' | 'guidelines' | 'support';

/** Opens a page in the phone's browser; undefined while there is no website. */
export const sitePage = (page: SitePage): (() => void) | undefined =>
  SITE_URL ? () => void Linking.openURL(`${SITE_URL}/${page}.html`) : undefined;
