import type Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { Brand } from './Brand';
import { StepArt, StepBackdrop } from './StepArt';
import { AppText } from './ui/AppText';

interface WizardFrameProps {
  /** The line under the app name ("A little about you."). Leave out when the step has its own heading. */
  tagline?: string;
  /** What this step is about, drawn beside the name on a decorated page. */
  art?: keyof typeof Ionicons.glyphMap;
  /** Step text and progress bar. */
  progress?: ReactNode;
  children: ReactNode;
  /** Pinned under the content: Back and Continue. */
  footer?: ReactNode;
}

/**
 * The shared shell of the sign-up and onboarding steps: app name, tagline, progress, scrolling
 * content that lifts above the keyboard, and a pinned row of buttons.
 */
export function WizardFrame({ tagline, art, progress, children, footer }: WizardFrameProps) {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {art ? <StepBackdrop /> : null}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: layout.screenPadding,
            paddingBottom: footer ? 24 : insets.bottom + 24,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          <View style={styles.brand}>
            <Brand />
            {tagline ? <AppText color="textSecondary">{tagline}</AppText> : null}
          </View>
          {art ? <StepArt icon={art} /> : null}
        </View>
        {progress}
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 12 },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 16, paddingTop: 28 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brand: { flex: 1, gap: 8 },
  footer: { paddingTop: 8 },
});
