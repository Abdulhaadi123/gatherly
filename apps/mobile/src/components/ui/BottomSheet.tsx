import { type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppModal } from './AppModal';
import { AppText } from './AppText';
import { Button } from './Button';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** In place of the Close button; the title is then centred under a small grip. */
  footer?: ReactNode;
  /** The title small and grey: a name over what can be done with it. */
  quietTitle?: boolean;
  /** Closes with a word beside the title in place of the button. */
  closeOnTop?: boolean;
  /** Nearly the whole screen, with a grip and no button: closes with a tap beside it. */
  tall?: boolean;
}

/** A panel from the bottom edge with a title and a Close button: rules, options, fine print. */
export function BottomSheet({
  visible,
  title,
  onClose,
  children,
  footer,
  quietTitle = false,
  closeOnTop = false,
  tall = false,
}: BottomSheetProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <AppModal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {/* A field inside the sheet must not end up under the keyboard. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityLabel={t('common.close')}
        />
        <View
          style={[
            styles.sheet,
            {
              maxHeight: height * (tall ? 0.88 : 0.8),
              backgroundColor: colors.surface,
              // Over the shade, so that it also shows around the round corners.
              marginTop: -radius.xl,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              // Android counts the open keyboard as a bottom inset, which the line above has
              // already made room for: use the inset from before any keyboard.
              paddingBottom: (initialWindowMetrics?.insets.bottom ?? insets.bottom) + 12,
            },
          ]}
        >
          {footer || tall ? (
            <View style={[styles.grip, { backgroundColor: colors.border }]} />
          ) : null}
          <View style={closeOnTop && styles.top}>
            <AppText
              variant={quietTitle ? 'body' : footer || closeOnTop ? 'heading' : 'title'}
              color={quietTitle ? 'textSecondary' : 'text'}
              align={footer ? 'center' : undefined}
              accessibilityRole="header"
            >
              {title}
            </AppText>
            {closeOnTop ? (
              <AppText color="primary" accessibilityRole="button" onPress={onClose}>
                {t('common.close')}
              </AppText>
            ) : null}
          </View>
          {/* "handled": a button works on the first tap while the keyboard is open. */}
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ??
            (tall || closeOnTop ? null : (
              <Button variant="secondary" label={t('common.close')} onPress={onClose} />
            ))}
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1 },
  sheet: { paddingHorizontal: 20, paddingTop: 22, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  body: { gap: 12 },
  grip: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center' },
});
