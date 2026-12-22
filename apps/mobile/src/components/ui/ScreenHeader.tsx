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
  /** Makes the title a button, such as a chat's name opening what it belongs to. */
  onTitlePress?: () => void;
  /** A cross instead of the arrow, for a sheet-like screen that is dismissed. */
  close?: boolean;
}

/** Round back button, the title beside it and an optional action. Mirrors in right-to-left languages. */
export function ScreenHeader({
  title,
  hideBack = false,
  close = false,
  right,
  onBack,
  onTitlePress,
}: ScreenHeaderProps) {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const size = layout.minTouchTarget + 4;

  return (
    <View style={styles.row}>
      {hideBack ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(close ? 'common.close' : 'common.back')}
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
            name={close ? 'close' : I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            size={24}
            color={colors.text}
          />
        </Pressable>
      )}
      <Pressable style={styles.title} disabled={!onTitlePress} onPress={onTitlePress}>
        <AppText variant="title" numberOfLines={1} accessibilityRole="header">
          {title}
        </AppText>
      </Pressable>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 64,
  },
  // The title takes what the back button and the action leave.
  title: { flex: 1 },
  circle: { alignItems: 'center', justifyContent: 'center' },
});
