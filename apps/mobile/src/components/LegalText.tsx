import { AppText, type AppTextProps } from './ui/AppText';
import { type SitePage, sitePage } from '@/lib/site';
import { pieces } from '@/lib/tagged';

type Props = Omit<AppTextProps, 'children'> & {
  /** A sentence whose tags name pages of the website: "Read our <terms>Terms</terms>." */
  sentence: string;
};

/** A sentence whose documents can be opened, once they are published. */
export function LegalText({ sentence, ...text }: Props) {
  return (
    <AppText {...text}>
      {pieces(sentence).map(({ text: words, tag }, index) => {
        const open = tag && sitePage(tag as SitePage);
        return open ? (
          <AppText
            key={index}
            variant={text.variant}
            color="primary"
            accessibilityRole="link"
            onPress={open}
          >
            {words}
          </AppText>
        ) : (
          words
        );
      })}
    </AppText>
  );
}
