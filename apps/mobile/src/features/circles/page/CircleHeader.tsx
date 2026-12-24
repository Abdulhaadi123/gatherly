import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { I18nManager, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { SaveButton } from '@/features/saved/SaveButton';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';
import { CATEGORY_ICON, categoryLabelKey } from '../categories';
import type { CircleDetail } from '../queries';

/** White text stays readable on any cover. */
const ON_COVER = '#FFFFFF';

interface CircleBarProps {
  circle: CircleDetail;
  /** Says which circle this is, on a page without its cover. */
  named: boolean;
  onMenu: () => void;
}

/** The white bar that stays on top: back, the circle's name where there is no cover, save and more. */
export function CircleBar({ circle, named, onMenu }: CircleBarProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const { top } = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        { paddingTop: top + 10, backgroundColor: colors.surface },
        named && {
          borderBottomLeftRadius: radius.lg,
          borderBottomRightRadius: radius.lg,
          borderColor: colors.border,
          borderBottomWidth: StyleSheet.hairlineWidth,
        },
      ]}
    >
      <HeaderButton
        icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/discover'))}
      />
      {named ? <Avatar uri={circle.coverUrl} name={circle.name} size={36} /> : null}
      <View style={styles.flex}>
        {named ? (
          <>
            <AppText variant="heading" numberOfLines={1} accessibilityRole="header">
              {circle.name}
            </AppText>
            <AppText variant="caption" color="textSecondary">
              {t('circles.memberCount', { count: circle.memberCount })}
            </AppText>
          </>
        ) : null}
      </View>
      {circle.status === 'APPROVED' ? (
        <>
          <SaveButton kind="circle" targetId={circle.id} />
          <HeaderButton icon="ellipsis-horizontal" label={t('circles.more')} onPress={onMenu} />
        </>
      ) : null}
    </View>
  );
}

/** The cover with the circle's name, what it is about and how many people are in it. */
export function CircleCover({ circle }: { circle: CircleDetail }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const line = (icon: keyof typeof Ionicons.glyphMap, text: string) => (
    <View style={styles.line}>
      <Ionicons name={icon} size={16} color={ON_COVER} />
      <AppText variant="bodyStrong" style={styles.onCover}>
        {text}
      </AppText>
    </View>
  );
  return (
    <View
      style={[
        styles.cover,
        { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
      ]}
    >
      <Image
        source={mediaSource(circle.coverUrl)}
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.surfaceMuted }]}
        contentFit="cover"
      />
      {/* Darkens towards the bottom, so the name stays readable on any picture. */}
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <View style={[styles.words, { paddingHorizontal: layout.screenPadding }]}>
        <AppText variant="display" accessibilityRole="header" style={styles.onCover}>
          {circle.name}
        </AppText>
        {circle.isLounge
          ? null
          : circle.skill
            ? line('school', circle.skill.name)
            : line(
                CATEGORY_ICON[circle.category] ?? 'sparkles',
                t(categoryLabelKey(circle.category)),
              )}
        {line('people', t('circles.memberCount', { count: circle.memberCount }))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 6,
    overflow: 'hidden',
  },
  cover: { height: 194, overflow: 'hidden', justifyContent: 'flex-end' },
  shade: {
    experimental_backgroundImage:
      'linear-gradient(to bottom, rgba(0,0,0,0) 20%, rgba(0,0,0,0.72) 100%)',
  },
  words: { gap: 2, paddingBottom: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onCover: { color: ON_COVER },
});
