import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  I18nManager,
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
}

/** Labelled input with error text. Aligns correctly in right-to-left languages. */
export function TextField({
  label,
  error,
  hint,
  secure = false,
  locked = false,
  multiline,
  ...input
}: TextFieldProps) {
  const { colors, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(secure);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      <AppText variant="bodyStrong">{label}</AppText>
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
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {t(error)}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color="textSecondary">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  box: { flexDirection: 'row', borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4, gap: 8 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
});
