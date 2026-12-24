import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

export type MeetTab = 'forYou' | 'liked';

interface MeetTabsProps {
  active: MeetTab;
  likedYou: number;
  onTab: (tab: MeetTab) => void;
}

/** "For you" and "Liked you", with "Boost me" at the far end. */
export function MeetTabs({ active, likedYou, onTab }: MeetTabsProps) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.tabs, { borderBottomColor: colors.border }]}>
      {(['forYou', 'liked'] as const).map((value) => {
        const selected = value === active;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => (selected ? undefined : onTab(value))}
            style={[
              styles.tab,
              {
                minHeight: layout.minTouchTarget,
                borderBottomColor: selected ? colors.text : 'transparent',
              },
            ]}
          >
            <AppText variant="bodyStrong" color={selected ? 'text' : 'textSecondary'}>
              {t(value === 'forYou' ? 'meet.tabs.forYou' : 'meet.tabs.likedYou')}
            </AppText>
            {value === 'liked' && likedYou > 0 ? (
              <View style={[styles.count, { backgroundColor: colors.tilePeach }]}>
                <AppText variant="caption">{likedYou > 99 ? '99+' : String(likedYou)}</AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      <View style={styles.spacer} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/meet/boost')}
        style={[styles.boost, { borderRadius: radius.pill, backgroundColor: colors.primarySoft }]}
      >
        <Ionicons name="flash" size={15} color={colors.primary} />
        <AppText variant="bodyStrong" color="primary" numberOfLines={1} style={styles.shrink}>
          {t('meet.tabs.boost')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 18, borderBottomWidth: 1 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 3 },
  count: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: { flex: 1 },
  boost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 6,
    flexShrink: 1,
  },
  shrink: { flexShrink: 1 },
});
