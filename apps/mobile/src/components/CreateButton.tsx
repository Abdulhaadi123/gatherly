import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Fab } from '@/components/ui/Fab';
import { useTheme } from '@/theme/theme';
import type { ColorTokens } from '@/theme/tokens';

interface CreateOption {
  key: 'plan' | 'event' | 'circle' | 'post' | 'sell';
  icon: keyof typeof Ionicons.glyphMap;
  tile: keyof ColorTokens;
  route: string;
}

const OPTIONS: CreateOption[] = [
  { key: 'plan', icon: 'people-outline', tile: 'tilePeach', route: '/plans/new' },
  { key: 'event', icon: 'calendar-outline', tile: 'tileLavender', route: '/events/new' },
  { key: 'circle', icon: 'chatbubbles-outline', tile: 'tileMint', route: '/circles/new' },
  { key: 'post', icon: 'create-outline', tile: 'tileBlue', route: '/posts/new' },
  { key: 'sell', icon: 'pricetag-outline', tile: 'tilePink', route: '/thrift/sell' },
];

const SIDE = 16;
const GAP = 12;

/** The floating "+" of Home and Discover, with the menu of what a person can create. */
export function CreateButton() {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { width, height } = useWindowDimensions();
  const cardWidth = Math.floor((width - SIDE * 2 - GAP) / 2);
  const round = layout.minTouchTarget;

  return (
    <>
      <Fab
        label={t('createMenu.title')}
        bottom={layout.tabBarHeight + layout.meetButtonLift + insets.bottom - 6}
        onPress={() => setOpen(true)}
      />

      <AppModal visible={open} animationType="slide" transparent onRequestClose={close}>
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
                  onPress={() => {
                    close();
                    router.push(option.route as Href);
                  }}
                  style={[
                    styles.option,
                    {
                      width: cardWidth,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radius.lg,
                    },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: colors[option.tile] }]}>
                    <Ionicons name={option.icon} size={24} color={colors.text} />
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
      </AppModal>
    </>
  );
}

const styles = StyleSheet.create({
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: SIDE, paddingTop: 10, gap: 14 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  option: { gap: 8, padding: 14, borderWidth: 1 },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
