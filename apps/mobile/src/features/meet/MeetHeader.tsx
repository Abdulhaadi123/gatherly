import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { RoundButton } from '@/components/ui/RoundButton';
import { useUnreadCount } from '@/features/notifications/queries';
import { useTheme } from '@/theme/theme';
import { MeetTabs } from './MeetTabs';
import { PreferencesSheet } from './PreferencesSheet';
import { useMeetStatus } from './queries';
import { TravelSheet } from './TravelSheet';

/** "Meet" with Travel Mode, preferences, Plus and the bell; under it the two lists and "Boost me". */
export function MeetHeader() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const unread = useUnreadCount().data?.count ?? 0;
  const status = useMeetStatus().data;
  const [sheet, setSheet] = useState<'travel' | 'preferences' | null>(null);
  const size = layout.minTouchTarget;

  return (
    <View style={{ paddingHorizontal: layout.screenPadding }}>
      <View style={styles.top}>
        <AppText variant="display" accessibilityRole="header" style={styles.title}>
          {t('meet.title')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('meet.travel.title')}
          accessibilityState={{ selected: !!status?.travel }}
          onPress={() => setSheet('travel')}
          style={[styles.icon, { width: size, height: size }]}
        >
          <Ionicons
            name={status?.travel ? 'airplane' : 'airplane-outline'}
            size={24}
            color={status?.travel ? colors.primary : colors.text}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('meet.preferences')}
          onPress={() => setSheet('preferences')}
          style={[styles.icon, { width: size, height: size }]}
        >
          <Ionicons name="options-outline" size={24} color={colors.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('meet.openPlus')}
          onPress={() => router.push('/meet/plans')}
          style={[
            styles.plus,
            { height: size, borderRadius: radius.pill, backgroundColor: colors.tilePeach },
          ]}
        >
          <Ionicons name="star" size={16} color={colors.text} />
          <AppText variant="bodyStrong">{t('meet.plusButton')}</AppText>
        </Pressable>
        <RoundButton
          icon="notifications-outline"
          label={t('header.notifications')}
          onPress={() => router.push('/notifications')}
        >
          {unread > 0 ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
        </RoundButton>
      </View>

      <MeetTabs
        active="forYou"
        likedYou={status?.likedYouCount ?? 0}
        onTab={() => router.push('/meet/liked')}
      />

      <TravelSheet visible={sheet === 'travel'} onClose={() => setSheet(null)} />
      <PreferencesSheet visible={sheet === 'preferences'} onClose={() => setSheet(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  title: { flex: 1 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  plus: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 },
  dot: { position: 'absolute', top: 9, end: 10, width: 8, height: 8, borderRadius: 4 },
});
