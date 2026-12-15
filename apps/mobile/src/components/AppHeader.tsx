import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './ui/AppText';

interface AppHeaderProps {
  /** Unread notification count. 0 hides the badge. */
  unread?: number;
  /** Initials shown in the avatar until the profile photo exists (Phase 1). */
  initials?: string;
  onPressBell?: () => void;
  onPressAvatar?: () => void;
}

/** Top bar of Home / Discover / Profile: wordmark, notification bell, avatar. */
export function AppHeader({
  unread = 0,
  initials = 'G',
  onPressBell,
  onPressAvatar,
}: AppHeaderProps) {
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const bell = layout.minTouchTarget + 4;

  return (
    <View style={[styles.row, { paddingHorizontal: layout.screenPadding }]}>
      <AppText variant="title">{t('app.name')}</AppText>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('header.notifications')}
          onPress={onPressBell}
          style={[
            styles.circle,
            shadow.card,
            { width: bell, height: bell, borderRadius: bell / 2, backgroundColor: colors.surface },
          ]}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {unread > 0 ? (
            <View
              style={[styles.badge, { backgroundColor: colors.danger, borderRadius: radius.pill }]}
            >
              <AppText variant="label" color="textOnPrimary" style={styles.badgeText}>
                {unread > 9 ? '9+' : String(unread)}
              </AppText>
            </View>
          ) : null}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('header.openProfile')}
          onPress={onPressAvatar}
          style={[
            styles.circle,
            {
              width: layout.headerAvatar + 6,
              height: layout.headerAvatar + 6,
              borderRadius: (layout.headerAvatar + 6) / 2,
              backgroundColor: colors.primarySoft,
            },
          ]}
        >
          <AppText variant="bodyStrong" color="primary">
            {initials}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    end: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { lineHeight: 14, fontSize: 11 },
});
