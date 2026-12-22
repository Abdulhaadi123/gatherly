import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { CATEGORY_ICON, type CircleCategory } from './categories';
import { type CircleCard, useJoinCircle, useLeaveCircle } from './queries';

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
  onPressJoined,
}: {
  circle: Pick<CircleCard, 'id' | 'myStatus' | 'requiresApproval' | 'status'>;
  compact?: boolean;
  /** Soft colours, for the button inside a card. */
  tonal?: boolean;
  /** "Join circle" rather than "Join", for the circle's own page. */
  longLabel?: boolean;
  /** Called when the person is now a member (not for a request that still waits). */
  onJoined?: () => void;
  /** What "Joined" does. A list opens the circle; the circle's own page opens its options instead. */
  onPressJoined?: () => void;
}) {
  const { t } = useTranslation();
  const join = useJoinCircle();
  const leave = useLeaveCircle();
  const fail = (e: unknown) => Alert.alert(t(errorKey(e)));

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
              onError: fail,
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
          onPress={() => leave.mutate(circle.id, { onError: fail })}
        />
      );
    default:
      return (
        <Button
          compact={compact}
          variant={tonal ? 'tonal' : 'secondary'}
          label={t('circles.joined')}
          onPress={onPressJoined ?? (() => openCircle(circle.id))}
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

/** One circle in the two-column browse grid: cover, category badge, name, size and city, and the join button. */
export function CircleTile({ circle, width }: { circle: CircleCard; width: number }) {
  const { colors, radius, typography } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.card,
        {
          width,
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
              height: Math.round(width * 0.58),
              backgroundColor: colors.surfaceMuted,
            }}
            contentFit="cover"
            transition={150}
            recyclingKey={circle.id}
          />
          <View style={styles.badgeSlot}>
            <CategoryBadge category={circle.category} size={44} square />
          </View>
        </View>
        <View style={styles.tileText}>
          {/* Room for two lines, so the buttons of neighbouring cards line up. */}
          <AppText
            variant="bodyStrong"
            numberOfLines={2}
            style={{ minHeight: typography.bodyStrong.lineHeight * 2 }}
          >
            {circle.name}
          </AppText>
          <AppText variant="caption" color="textSecondary" numberOfLines={1}>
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
  badgeSlot: { position: 'absolute', bottom: -18, start: 10 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
  card: { borderWidth: 1, overflow: 'hidden' },
  tileText: { paddingTop: 26, paddingHorizontal: 12, gap: 2 },
  tileAction: { padding: 12 },
});
