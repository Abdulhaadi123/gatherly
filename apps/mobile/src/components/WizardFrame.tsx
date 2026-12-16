import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './ui/AppText';

interface WizardFrameProps {
  /** The line under the app name ("A little about you."). Leave out when the step has its own heading. */
  tagline?: string;
  /** Step text and progress bar. */
  progress: ReactNode;
  children: ReactNode;
  /** Pinned under the content: Back and Continue. */
  footer: ReactNode;
}

/**
 * The shared shell of the sign-up and onboarding steps: app name, tagline, progress, scrolling
 * content that lifts above the keyboard, and a pinned row of buttons.
 */
export function WizardFrame({ tagline, progress, children, footer }: WizardFrameProps) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <AppText variant="title" color="primary" accessibilityRole="header">
            {t('app.name')}
          </AppText>
          {tagline ? (
            <AppText variant="body" color="textSecondary">
              {tagline}
            </AppText>
          ) : null}
        </View>
        {progress}
        {children}
      </ScrollView>
      <View
        style={[
          styles.footer,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 12 },
        ]}
      >
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 16, paddingBottom: 24, paddingTop: 20 },
  brand: { gap: 2 },
  footer: { paddingTop: 8 },
});
