import { Ionicons } from '@expo/vector-icons';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';
import { Button } from './Button';

export interface Choice {
  id: string;
  label: string;
}

interface ChoiceSheetProps {
  visible: boolean;
  title: string;
  options: Choice[];
  selected: string[];
  /** Maximum selections. 1 = single choice (closes on tap). */
  max?: number;
  onChange: (selected: string[]) => void;
  onClose: () => void;
}

/** Bottom sheet to pick one or several items from a list (city, skills, interests, report reason). */
export function ChoiceSheet({
  visible,
  title,
  options,
  selected,
  max = 1,
  onChange,
  onClose,
}: ChoiceSheetProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const single = max === 1;

  const toggle = (id: string) => {
    if (single) {
      onChange([id]);
      onClose();
      return;
    }
    if (selected.includes(id)) onChange(selected.filter((s) => s !== id));
    else if (selected.length < max) onChange([...selected, id]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <View style={styles.titleRow}>
          <AppText variant="title" style={styles.flex}>
            {title}
          </AppText>
          {!single ? (
            <AppText variant="caption" color="textSecondary">
              {selected.length}/{max}
            </AppText>
          ) : null}
        </View>
        <FlatList
          data={options}
          keyExtractor={(o) => o.id}
          style={styles.list}
          renderItem={({ item }) => {
            const on = selected.includes(item.id);
            const blocked = !on && !single && selected.length >= max;
            return (
              <Pressable
                accessibilityRole={single ? 'button' : 'checkbox'}
                accessibilityState={{ checked: on, disabled: blocked }}
                onPress={() => toggle(item.id)}
                disabled={blocked}
                style={[
                  styles.option,
                  { borderBottomColor: colors.border, opacity: blocked ? 0.4 : 1 },
                ]}
              >
                <AppText variant={on ? 'bodyStrong' : 'body'} style={styles.flex}>
                  {item.label}
                </AppText>
                {on ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
              </Pressable>
            );
          }}
        />
        {!single ? <Button label={t('common.done')} onPress={onClose} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { maxHeight: '75%', paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  list: { flexGrow: 0 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
});
