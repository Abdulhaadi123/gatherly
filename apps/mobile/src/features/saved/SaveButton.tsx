import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type SavedKind, useSavedState, useToggleSaved } from './queries';

interface SaveButtonProps {
  kind: SavedKind;
  targetId: string;
  /** Extra placement or background (the round buttons that sit on a cover picture). */
  style?: StyleProp<ViewStyle>;
  /** A small pill that also says "Save" / "Saved". */
  labelled?: boolean;
}

/** A bookmark icon that saves or unsaves a circle, a plan, an event or a person. */
export function SaveButton({ kind, targetId, style, labelled }: SaveButtonProps) {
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
      onPress={() => toggle.mutate(!saved, { onError: sayError })}
      hitSlop={6}
      style={[
        styles.base,
        { minWidth: layout.minTouchTarget, minHeight: layout.minTouchTarget },
        labelled && [styles.pill, { backgroundColor: colors.surface, borderColor: colors.border }],
        style,
      ]}
    >
      <Ionicons
        name={saved ? 'bookmark' : 'bookmark-outline'}
        size={labelled ? 16 : 22}
        color={saved ? colors.primary : colors.text}
      />
      {labelled ? (
        <AppText variant="bodyStrong">{t(saved ? 'saved.saved' : 'saved.save')}</AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 999,
  },
});
