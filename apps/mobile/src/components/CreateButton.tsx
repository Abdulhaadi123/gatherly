import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

interface CreateOption {
  key: 'plan' | 'event' | 'circle' | 'post' | 'sell';
  icon: keyof typeof Ionicons.glyphMap;
  /** Where it goes. An option without a route is not built yet and shows "soon". */
  route?: string;
}

const OPTIONS: CreateOption[] = [
  { key: 'plan', icon: 'people-outline', route: '/plans/new' },
  { key: 'event', icon: 'calendar-outline' },
  { key: 'circle', icon: 'sparkles-outline', route: '/circles/new' },
  { key: 'post', icon: 'create-outline', route: '/posts/new' },
  { key: 'sell', icon: 'pricetag-outline' },
];

/** The floating "+" of Home and Discover, with the menu of what a person can create. */
export function CreateButton() {
  const { colors, radius, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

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
                backgroundColor: colors.background,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingBottom: insets.bottom + 16,
              },
            ]}
          >
            <AppText variant="title" style={styles.title}>
              {t('createMenu.title')}
            </AppText>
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
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radius.lg,
                    opacity: option.route ? 1 : 0.55,
                  },
                ]}
              >
                <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name={option.icon} size={22} color={colors.primary} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{t(`createMenu.${option.key}.title`)}</AppText>
                  <AppText variant="caption" color="textSecondary">
                    {t(`createMenu.${option.key}.body`)}
                  </AppText>
                </View>
                {option.route ? (
                  <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                ) : (
                  <AppText variant="label" color="textSecondary">
                    {t('createMenu.soon')}
                  </AppText>
                )}
              </Pressable>
            ))}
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
  sheet: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  title: { marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderWidth: 1 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
