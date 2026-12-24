import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';
import { Avatar } from './Avatar';

interface ScreenHeaderProps {
  title: string;
  /** A small line under the title. */
  subtitle?: string;
  /** The face of a chat, before its name. The arrow is then drawn without its circle. */
  photo?: { uri: string | null; square?: boolean };
  /** Hide the back arrow on the first screen of a flow. */
  hideBack?: boolean;
  right?: ReactNode;
  onBack?: () => void;
  /** Makes the title a button, such as a chat's name opening what it belongs to. */
  onTitlePress?: () => void;
  /** An arrow after the title: it leads somewhere. */
  leads?: boolean;
  /** The small line does something of its own. */
  onSubtitlePress?: () => void;
  /** A cross instead of the arrow, for a sheet-like screen that is dismissed. */
  close?: boolean;
  /** Only an arrow, without its circle: the page has a title of its own further down. */
  bare?: boolean;
}

/** Round back button, the title beside it and an optional action. Mirrors in right-to-left languages. */
export function ScreenHeader({
  title,
  subtitle,
  photo,
  hideBack = false,
  close = false,
  bare = false,
  right,
  onBack,
  onTitlePress,
  leads = false,
  onSubtitlePress,
}: ScreenHeaderProps) {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const size = layout.minTouchTarget + 4;
  const back = I18nManager.isRTL ? 'forward' : 'back';
  const arrow = close ? 'close' : bare ? (`arrow-${back}` as const) : (`chevron-${back}` as const);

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
            photo || bare
              ? { width: 28, height: size }
              : [
                  shadow.card,
                  {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    backgroundColor: colors.surface,
                  },
                ],
          ]}
          hitSlop={photo || bare ? 10 : undefined}
        >
          <Ionicons name={arrow} size={24} color={colors.text} />
        </Pressable>
      )}
      <Pressable style={styles.title} disabled={!onTitlePress} onPress={onTitlePress}>
        {photo ? <Avatar uri={photo.uri} name={title} size={40} square={photo.square} /> : null}
        <View style={styles.words}>
          <View style={styles.name}>
            <AppText
              variant={photo ? 'bodyStrong' : 'title'}
              numberOfLines={1}
              accessibilityRole="header"
              style={styles.shrinks}
            >
              {title}
            </AppText>
            {leads ? (
              <Ionicons
                name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                size={16}
                color={colors.textSecondary}
              />
            ) : null}
          </View>
          {subtitle ? (
            <AppText
              variant="caption"
              color="textSecondary"
              numberOfLines={1}
              onPress={onSubtitlePress}
              accessibilityRole={onSubtitlePress ? 'button' : undefined}
            >
              {subtitle}
            </AppText>
          ) : null}
        </View>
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
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrinks: { flexShrink: 1 },
  circle: { alignItems: 'center', justifyContent: 'center' },
});
