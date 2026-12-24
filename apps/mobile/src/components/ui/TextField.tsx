import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  I18nManager,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  label: string;
  /** i18n key of an error message, or null. */
  error?: string | null;
  hint?: string;
  /** Shows a show/hide toggle (passwords). */
  secure?: boolean;
  /** Greys the field out (locked values). */
  locked?: boolean;
  /** Says so beside the label. */
  optional?: boolean;
  /** Small capitals for the label, as on long forms. */
  caps?: boolean;
  /** Keeps the label for screen readers only, where the box explains itself (a search). */
  hideLabel?: boolean;
  /** "12/200" under the box; needs `maxLength`. */
  counter?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  /** A short note at the far end of the label row ("Required", "12/500"). */
  aside?: string;
}

/** Labelled input with error text. Aligns correctly in right-to-left languages. */
export function TextField({
  label,
  error,
  hint,
  secure = false,
  locked = false,
  optional = false,
  caps = false,
  hideLabel = false,
  counter = false,
  icon,
  aside,
  multiline,
  ...input
}: TextFieldProps) {
  const { colors, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(secure);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      {hideLabel ? null : (
        <View style={styles.labelRow}>
          <AppText
            variant={caps ? 'label' : 'bodyStrong'}
            color={caps ? 'textSecondary' : 'text'}
            style={styles.label}
          >
            {label}
            {optional ? (
              <AppText variant="caption" color="textSecondary" style={styles.optional}>
                {`  ${t('common.optional')}`}
              </AppText>
            ) : null}
          </AppText>
          {aside ? (
            <AppText variant="caption" color="textSecondary">
              {aside}
            </AppText>
          ) : null}
          {multiline && focused ? (
            // Return begins a new line here, so something else has to put the keyboard away.
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => Keyboard.dismiss()}
              style={[
                styles.done,
                {
                  borderColor: colors.primary,
                  backgroundColor: colors.primarySoft,
                  borderRadius: radius.pill,
                },
              ]}
            >
              <AppText variant="small" color="primary">
                {t('common.done')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      )}
      <View
        style={[
          styles.box,
          {
            borderRadius: radius.md,
            backgroundColor: locked ? colors.surfaceMuted : colors.surface,
            borderColor: error ? colors.danger : focused ? colors.primary : colors.border,
            minHeight: multiline ? 112 : 52,
            alignItems: multiline ? 'flex-start' : 'center',
          },
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={colors.textSecondary}
            style={multiline && styles.topIcon}
          />
        ) : null}
        <TextInput
          {...input}
          multiline={multiline}
          editable={!locked && input.editable !== false}
          secureTextEntry={hidden}
          accessibilityLabel={label}
          placeholderTextColor={colors.textSecondary}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[
            styles.input,
            {
              color: locked ? colors.textSecondary : colors.text,
              fontFamily: fontFamily.regular,
              textAlign: I18nManager.isRTL ? 'right' : 'left',
              textAlignVertical: multiline ? 'top' : 'center',
            },
          ]}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('common.showPassword') : t('common.hidePassword')}
            hitSlop={12}
            onPress={() => setHidden((h) => !h)}
          >
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={22}
              color={colors.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>
      {error || hint || counter ? (
        <View style={styles.under}>
          <AppText
            variant="caption"
            color={error ? 'danger' : 'textSecondary'}
            accessibilityLiveRegion={error ? 'polite' : 'none'}
            style={styles.label}
          >
            {error ? t(error) : hint}
          </AppText>
          {counter ? (
            <AppText variant="caption" color="textSecondary">
              {`${input.value?.length ?? 0}/${input.maxLength}`}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1 },
  // As high as a line of the label: the page must not jump when it comes and goes.
  done: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 4, marginVertical: -2 },
  box: { flexDirection: 'row', borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4, gap: 8 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  topIcon: { marginTop: 12 },
  optional: { textTransform: 'none', letterSpacing: 0 },
  under: { flexDirection: 'row', gap: 12 },
});
