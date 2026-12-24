import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';

export interface SheetAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface ActionSheetProps {
  title: string;
  /** Empty places are left out, so an action can be offered with a condition in front of it. */
  actions: (SheetAction | false | null | undefined)[];
  onClose: () => void;
  /** Rows without lines around them, under a small title. */
  plain?: boolean;
}

/** What can be done with something, as a list from the bottom edge. Mount it while it is open. */
export function ActionSheet({ title, actions, onClose, plain = false }: ActionSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      visible
      title={title}
      onClose={onClose}
      quietTitle={plain}
      footer={
        plain ? (
          <Button variant="plain" label={t('common.cancel')} onPress={onClose} />
        ) : (
          <ActionRow icon="close" label={t('common.cancel')} onPress={onClose} />
        )
      }
    >
      {actions.map((action) =>
        action ? <ActionRow key={action.label} {...action} plain={plain} /> : null,
      )}
    </BottomSheet>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  danger = false,
  disabled = false,
  plain = false,
}: SheetAction & { plain?: boolean }) {
  const { colors, radius } = useTheme();
  const color = danger ? 'danger' : 'text';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        plain
          ? styles.plain
          : [
              styles.lined,
              {
                borderRadius: radius.lg,
                borderColor: danger ? colors.danger : colors.border,
                backgroundColor: danger ? colors.dangerSoft : colors.surface,
              },
            ],
        { opacity: pressed || disabled ? 0.6 : 1 },
      ]}
    >
      <Ionicons name={icon} size={22} color={colors[color]} />
      <AppText variant={plain ? 'body' : 'button'} color={color} style={plain && styles.words}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  plain: { minHeight: 44, paddingHorizontal: 6 },
  lined: { minHeight: 52, paddingHorizontal: 18, borderWidth: 1 },
  words: { fontSize: 17 },
});
