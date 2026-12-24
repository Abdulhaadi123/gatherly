import { Linking, Pressable, StyleSheet } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import type { Post } from './queries';

/** What the page a post links to says about itself. */
export function LinkCard({ link }: { link: NonNullable<Post['linkPreview']> }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${link.title}. ${link.host}`}
      onPress={() => void Linking.openURL(link.url).catch(() => undefined)}
      style={[styles.card, { borderColor: colors.border, borderRadius: radius.md }]}
    >
      <AppText variant="caption" color="textSecondary" numberOfLines={1}>
        {link.host}
      </AppText>
      <AppText variant="bodyStrong" numberOfLines={2}>
        {link.title}
      </AppText>
      {link.description ? (
        <AppText variant="caption" color="textSecondary" numberOfLines={3}>
          {link.description}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({ card: { borderWidth: 1, padding: 14, gap: 4 } });
