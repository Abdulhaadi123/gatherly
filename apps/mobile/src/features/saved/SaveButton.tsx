import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { type SavedKind, useSavedState, useToggleSaved } from './queries';

interface SaveButtonProps {
  kind: SavedKind;
  targetId: string;
  /** Extra placement or background (the round buttons that sit on a cover picture). */
  style?: StyleProp<ViewStyle>;
}

/** A bookmark icon that saves or unsaves a circle, a plan or a person. */
export function SaveButton({ kind, targetId, style }: SaveButtonProps) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const state = useSavedState(kind, targetId);
  const toggle = useToggleSaved(kind, targetId);
  const saved = state.data?.saved ?? false;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(saved ? 'saved.remove' : 'saved.add')}
      accessibilityState={{ selected: saved, disabled: !state.data }}
      disabled={!state.data || toggle.isPending}
      onPress={() => toggle.mutate(!saved, { onError: (e) => Alert.alert(t(errorKey(e))) })}
      hitSlop={6}
      style={[
        styles.base,
        { minWidth: layout.minTouchTarget, minHeight: layout.minTouchTarget },
        style,
      ]}
    >
      <Ionicons
        name={saved ? 'bookmark' : 'bookmark-outline'}
        size={22}
        color={saved ? colors.primary : colors.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
});
