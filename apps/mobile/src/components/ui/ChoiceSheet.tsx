import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppModal } from './AppModal';
import { AppText } from './AppText';
import { Button } from './Button';
import { TextField } from './TextField';

export interface Choice {
  id: string;
  label: string;
}

interface ChoiceSheetProps {
  visible: boolean;
  title: string;
  /** What the list is limited to ("Pakistan"). */
  subtitle?: string;
  options: Choice[];
  selected: string[];
  /** Maximum selections. 1 = single choice (closes on tap). */
  max?: number;
  /** Adds a search box with these words in it, for a list too long to scan. */
  searchLabel?: string;
  /** Draws every option as a card of its own with this icon. */
  icon?: keyof typeof Ionicons.glyphMap;
  onChange: (selected: string[]) => void;
  onClose: () => void;
}

/** Bottom sheet to pick one or several items from a list (city, skills, interests, report reason). */
export function ChoiceSheet({
  visible,
  title,
  subtitle,
  options,
  selected,
  max = 1,
  searchLabel,
  icon,
  onChange,
  onClose,
}: ChoiceSheetProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const single = max === 1;
  const needle = query.trim().toLocaleLowerCase();
  const shown = needle
    ? options.filter((o) => o.label.toLocaleLowerCase().includes(needle))
    : options;

  const close = () => {
    setQuery('');
    onClose();
  };

  const toggle = (id: string) => {
    if (single) {
      onChange([id]);
      close();
      return;
    }
    if (selected.includes(id)) onChange(selected.filter((s) => s !== id));
    else if (selected.length < max) onChange([...selected, id]);
  };

  return (
    <AppModal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={close}
          accessibilityLabel={t('common.close')}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: icon ? colors.surface : colors.background,
              // Over the shade, so that it also shows around the round corners.
              marginTop: -radius.xl,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              // The keyboard counts as a bottom inset on Android: use the one from before it.
              paddingBottom: (initialWindowMetrics?.insets.bottom ?? insets.bottom) + 12,
            },
          ]}
        >
          <View style={[styles.grip, { backgroundColor: colors.border }]} />
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <AppText variant="title" accessibilityRole="header">
                {title}
              </AppText>
              {subtitle ? <AppText color="textSecondary">{subtitle}</AppText> : null}
            </View>
            {!single ? (
              <AppText variant="caption" color="textSecondary">
                {selected.length}/{max}
              </AppText>
            ) : null}
          </View>
          {searchLabel ? (
            <TextField
              label={searchLabel}
              placeholder={searchLabel}
              hideLabel
              icon="search"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
            />
          ) : null}
          <FlatList
            data={shown}
            keyExtractor={(o) => o.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              needle ? <AppText color="textSecondary">{t('common.noMatches')}</AppText> : undefined
            }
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
                    { borderColor: colors.border, opacity: blocked ? 0.4 : 1 },
                    icon && [
                      styles.card,
                      { borderRadius: radius.md, backgroundColor: colors.background },
                    ],
                  ]}
                >
                  {icon ? (
                    <View style={[styles.icon, { backgroundColor: colors.surface }]}>
                      <Ionicons name={icon} size={16} color={colors.text} />
                    </View>
                  ) : null}
                  <AppText variant={on ? 'bodyStrong' : 'body'} style={styles.flex}>
                    {item.label}
                  </AppText>
                  {on ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            }}
          />
          {!single ? <Button label={t('common.done')} onPress={close} /> : null}
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { maxHeight: '75%', paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  grip: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  card: { borderWidth: 1, borderBottomWidth: 1, paddingHorizontal: 12, marginBottom: 8 },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
