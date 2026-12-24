import { Linking } from 'react-native';
import { linkPieces } from '@/lib/links';
import { AppText, type AppTextProps } from './ui/AppText';

type Props = Omit<AppTextProps, 'children'> & {
  children: string;
  /** The colour of the addresses, where the usual purple cannot be read. */
  linkColor?: AppTextProps['color'];
};

/** What somebody wrote, with its web addresses to tap. */
export function LinkedText({ children, linkColor = 'primary', ...text }: Props) {
  const pieces = linkPieces(children);
  return (
    <AppText {...text}>
      {pieces.map(({ text: words, url }, index) =>
        url ? (
          <AppText
            key={index}
            variant="bodyStrong"
            color={linkColor}
            accessibilityRole="link"
            // A phone without a browser simply does nothing.
            onPress={() => void Linking.openURL(url).catch(() => undefined)}
            style={[text.style, { textDecorationLine: 'underline' }]}
          >
            {words}
          </AppText>
        ) : (
          words
        ),
      )}
    </AppText>
  );
}
