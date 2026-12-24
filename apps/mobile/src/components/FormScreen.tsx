import { type ReactNode, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { ScreenHeader } from './ui/ScreenHeader';

interface FormScreenProps {
  title?: string;
  hideBack?: boolean;
  /** The back arrow without its circle. */
  bareBack?: boolean;
  headerRight?: ReactNode;
  /** Overrides the back arrow (e.g. to ask about unsaved changes). */
  onBack?: () => void;
  children: ReactNode;
  /** Pinned below the form (primary button). */
  footer?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
}

/** Screen for forms: header, scrolling fields that lift above the keyboard, optional pinned footer. */
export function FormScreen({
  title = '',
  hideBack,
  bareBack,
  headerRight,
  onBack,
  children,
  footer,
  scrollRef,
}: FormScreenProps) {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {title || !hideBack ? (
        <ScreenHeader
          title={title}
          hideBack={hideBack}
          bare={bareBack}
          right={headerRight}
          onBack={onBack}
        />
      ) : null}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding },
          footer ? null : { paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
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
  content: { gap: 16, paddingBottom: 32, paddingTop: 8 },
  footer: { paddingTop: 8 },
});
