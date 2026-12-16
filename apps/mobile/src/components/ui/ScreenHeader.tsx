import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ScreenHeaderProps {
  title: string;
  /** Hide the back arrow on the first screen of a flow. */
  hideBack?: boolean;
  right?: ReactNode;
  onBack?: () => void;
}

/** Back arrow + centred title + optional action. The arrow mirrors in right-to-left languages. */
export function ScreenHeader({ title, hideBack = false, right, onBack }: ScreenHeaderProps) {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const size = layout.minTouchTarget + 4;

  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {hideBack ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={
              onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/(tabs)')))
            }
            style={[
              styles.circle,
              shadow.card,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Ionicons
              name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
              size={22}
              color={colors.text}
            />
          </Pressable>
        )}
      </View>
      <AppText variant="heading" style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </AppText>
      <View style={[styles.side, styles.sideEnd]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 64,
  },
  // Each side is at least as wide as the back button but grows to fit its content (a "Save" or
  // "Mark all read" button); the title takes whatever is left.
  side: { minWidth: 88, alignItems: 'flex-start', flexShrink: 0 },
  sideEnd: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
  circle: { alignItems: 'center', justifyContent: 'center' },
});
