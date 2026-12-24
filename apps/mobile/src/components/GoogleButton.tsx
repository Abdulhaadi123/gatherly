import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './ui/AppText';

/**
 * "Continue with Google". Present so the layout matches the reference, but switched off: Google
 * sign-in is paused until a staging environment and Google credentials exist. Nothing else depends on it.
 */
export function GoogleButton() {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('auth.google')}
        accessibilityState={{ disabled: true }}
        disabled
        style={[
          styles.button,
          {
            minHeight: Math.max(52, layout.minTouchTarget),
            borderRadius: radius.pill,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Ionicons name="logo-google" size={20} color={colors.textSecondary} />
        <AppText variant="button" color="textSecondary">
          {t('auth.google')}
        </AppText>
      </Pressable>
      <AppText variant="caption" color="textSecondary" align="center">
        {t('auth.googleSoon')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    opacity: 0.7,
  },
});
