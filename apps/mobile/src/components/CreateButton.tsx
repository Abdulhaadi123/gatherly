import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import type { ColorTokens } from '@/theme/tokens';

interface CreateOption {
  key: 'plan' | 'event' | 'circle' | 'post' | 'sell';
  icon: keyof typeof Ionicons.glyphMap;
  tile: keyof ColorTokens;
  /** Where it goes. An option without a route is not built yet and shows "soon". */
  route?: string;
}

const OPTIONS: CreateOption[] = [
  { key: 'plan', icon: 'people-outline', tile: 'tilePeach', route: '/plans/new' },
  { key: 'event', icon: 'calendar-outline', tile: 'tileLavender', route: '/events/new' },
  { key: 'circle', icon: 'chatbubbles-outline', tile: 'tileMint', route: '/circles/new' },
  { key: 'post', icon: 'create-outline', tile: 'tileBlue', route: '/posts/new' },
  { key: 'sell', icon: 'pricetag-outline', tile: 'tilePink' },
];

const SIDE = 16;
const GAP = 12;

/** The floating "+" of Home and Discover, with the menu of what a person can create. */
export function CreateButton() {
  const { colors, radius, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { width, height } = useWindowDimensions();
  const cardWidth = Math.floor((width - SIDE * 2 - GAP) / 2);
  const round = layout.minTouchTarget;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('createMenu.title')}
        onPress={() => setOpen(true)}
        style={[
          styles.fab,
          shadow.floating,
          {
            backgroundColor: colors.primary,
            bottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom - 6,
          },
        ]}
      >
        <Ionicons name="add" size={30} color={colors.textOnPrimary} />
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={close}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={close}
          accessibilityLabel={t('common.close')}
        />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <View
            style={[
              styles.sheet,
              {
                maxHeight: height * 0.85,
                backgroundColor: colors.background,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingBottom: insets.bottom + 16,
              },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.titleRow}>
              <AppText variant="display" accessibilityRole="header" style={styles.flex}>
                {t('createMenu.title')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={close}
                style={[
                  styles.close,
                  {
                    width: round,
                    height: round,
                    borderRadius: round / 2,
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
              {OPTIONS.map((option) => (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !option.route }}
                  disabled={!option.route}
                  onPress={() => {
                    close();
                    if (option.route) router.push(option.route as Href);
                  }}
                  style={[
                    styles.option,
                    {
                      width: cardWidth,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radius.lg,
                      opacity: option.route ? 1 : 0.55,
                    },
                  ]}
                >
                  <View style={styles.optionTop}>
                    <View style={[styles.icon, { backgroundColor: colors[option.tile] }]}>
                      <Ionicons name={option.icon} size={24} color={colors.text} />
                    </View>
                    {option.route ? null : (
                      <AppText variant="label" color="textSecondary">
                        {t('createMenu.soon')}
                      </AppText>
                    )}
                  </View>
                  <AppText variant="heading">{t(`createMenu.${option.key}.title`)}</AppText>
                  <AppText variant="caption" color="textSecondary">
                    {t(`createMenu.${option.key}.body`)}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    end: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: SIDE, paddingTop: 10, gap: 14 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  option: { gap: 8, padding: 14, borderWidth: 1 },
  optionTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
