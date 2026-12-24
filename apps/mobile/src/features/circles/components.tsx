import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { cityName } from '@/lib/city';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { CATEGORY_ICON, type CircleCategory } from './categories';
import { type CircleCard, useJoinCircle, useLeaveCircle } from './queries';

/** Width by height of a cover in a list. */
const COVER_RATIO = 2.63;

export const openCircle = (id: string) => router.push(`/circles/${id}` as Href);

/** The round badge that sits on the corner of a cover and tells the category at a glance. */
export function CategoryBadge({
  category,
  size = 36,
  square = false,
}: {
  category: string;
  size?: number;
  square?: boolean;
}) {
  const { colors } = useTheme();
  const icon = CATEGORY_ICON[category as CircleCategory] ?? 'sparkles-outline';
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: square ? Math.round(size * 0.3) : size / 2,
          backgroundColor: colors.primarySoft,
          borderColor: colors.surface,
        },
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={colors.primary} />
    </View>
  );
}

/**
 * Join / Request to join / Request sent / Joined, depending on how the person stands with the circle.
 * Joining needs no extra screen; taking back a request or opening a joined circle is one tap.
 */
export function JoinButton({
  circle,
  compact = true,
  tonal = false,
  longLabel = false,
  onJoined,
}: {
  circle: Pick<CircleCard, 'id' | 'myStatus' | 'requiresApproval' | 'status'>;
  compact?: boolean;
  /** Soft colours, for the button inside a card. */
  tonal?: boolean;
  /** "Join circle" rather than "Join", for the circle's own page. */
  longLabel?: boolean;
  /** Called when the person is now a member (not for a request that still waits). */
  onJoined?: () => void;
}) {
  const { t } = useTranslation();
  const join = useJoinCircle();
  const leave = useLeaveCircle();

  if (circle.status === 'PENDING' || circle.status === 'REJECTED') {
    return (
      <StatusPill
        label={t(circle.status === 'PENDING' ? 'circles.inReview' : 'circles.notApproved')}
      />
    );
  }

  switch (circle.myStatus) {
    case 'none':
      return (
        <Button
          compact={compact}
          variant={tonal ? 'tonal' : 'primary'}
          label={t(
            circle.requiresApproval
              ? 'circles.requestToJoin'
              : longLabel
                ? 'circles.joinCircle'
                : 'circles.join',
          )}
          loading={join.isPending}
          onPress={() =>
            join.mutate(circle.id, {
              onError: sayError,
              onSuccess: (result) => {
                if (result.myStatus === 'member') onJoined?.();
              },
            })
          }
        />
      );
    case 'requested':
      return (
        <Button
          compact={compact}
          variant={tonal ? 'tonal' : 'secondary'}
          label={t('circles.requested')}
          loading={leave.isPending}
          accessibilityHint={t('circles.requestedHint')}
          onPress={() => leave.mutate(circle.id, { onError: sayError })}
        />
      );
    default:
      return (
        <Button
          compact={compact}
          variant={tonal ? 'done' : 'secondary'}
          icon={tonal ? 'checkmark' : undefined}
          label={t('circles.joined')}
          onPress={() => openCircle(circle.id)}
        />
      );
  }
}

export function StatusPill({ label }: { label: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.primarySoft, borderRadius: radius.pill }]}>
      <AppText variant="label" color="primary">
        {label}
      </AppText>
    </View>
  );
}

/** One circle in a list: cover, category badge, name, size and city, and the join button. */
export function CircleTile({ circle }: { circle: CircleCard }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.lg,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={circle.name}
        onPress={() => openCircle(circle.id)}
      >
        <View>
          <Image
            source={mediaSource(circle.coverUrl)}
            style={{
              width: '100%',
              aspectRatio: COVER_RATIO,
              backgroundColor: colors.surfaceMuted,
            }}
            contentFit="cover"
            transition={150}
            recyclingKey={circle.id}
          />
          <View style={styles.badgeSlot}>
            <CategoryBadge category={circle.category} size={48} square />
          </View>
        </View>
        <View style={styles.tileText}>
          <AppText variant="heading" numberOfLines={2}>
            {circle.name}
          </AppText>
          <AppText color="textSecondary" numberOfLines={1}>
            {t('circles.membersCity', { count: circle.memberCount, city: cityName(circle.city) })}
          </AppText>
        </View>
      </Pressable>
      <View style={styles.tileAction}>
        <JoinButton circle={circle} tonal />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  badgeSlot: { position: 'absolute', bottom: -22, start: 16 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
  card: { borderWidth: 1, overflow: 'hidden' },
  tileText: { paddingTop: 30, paddingHorizontal: 18, gap: 4 },
  tileAction: { padding: 18, paddingTop: 16 },
});
