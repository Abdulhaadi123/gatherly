import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { CircleGallery } from '@/features/events/CircleGallery';
import { PersonRow } from '@/features/friends/components';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { type CircleDetail, useCircleMembers } from '../queries';

type Shown = 'people' | 'photos';

/** The About tab: where it is, what it is about, who is in it and pictures from its events. */
export function CircleAbout({ circle, isMember }: { circle: CircleDetail; isMember: boolean }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [shown, setShown] = useState<Shown | null>(null);
  const owner = circle.runBy;
  // A circle that is still being reviewed has no public People list yet.
  const live = circle.status === 'APPROVED';
  const pills: Shown[] = isMember ? ['people', 'photos'] : ['people'];

  return (
    <View style={styles.section}>
      <AppText color="textSecondary">{cityName(circle.city)}</AppText>
      <AppText style={styles.words}>{circle.description}</AppText>
      {live ? (
        <View style={styles.pills}>
          {pills.map((key) => (
            <Button
              key={key}
              compact
              variant={shown === key ? 'outlined' : 'secondary'}
              label={t(`circles.${key}`)}
              onPress={() => setShown(shown === key ? null : key)}
            />
          ))}
        </View>
      ) : null}
      {shown === 'people' ? <People circleId={circle.id} /> : null}
      {shown === 'photos' ? <CircleGallery circleId={circle.id} /> : null}

      {owner ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('circles.runBy')} ${owner.displayName}`}
          onPress={() => router.push(`/users/${owner.id}` as Href)}
          style={[
            styles.runBy,
            {
              borderColor: colors.border,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
            },
          ]}
        >
          <Avatar uri={owner.photoUrl} name={owner.displayName} size={48} />
          <View style={styles.flex}>
            <AppText variant="label" color="textSecondary">
              {t('circles.runBy')}
            </AppText>
            <AppText variant="bodyStrong">{owner.displayName}</AppText>
          </View>
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={20}
            color={colors.textSecondary}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

function People({ circleId }: { circleId: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const members = useCircleMembers(circleId);

  if (members.isPending) return <ActivityIndicator color={colors.primary} />;
  return (
    <View>
      {flattenPages(members.data).map((m) => (
        <PersonRow key={m.user.id} user={m.user}>
          {m.role !== 'MEMBER' ? (
            <AppText variant="label" color="primary">
              {t(m.role === 'OWNER' ? 'circles.owner' : 'circles.admin')}
            </AppText>
          ) : null}
        </PersonRow>
      ))}
      {members.hasNextPage ? (
        <Button
          variant="secondary"
          label={t('circles.showMorePeople')}
          loading={members.isFetchingNextPage}
          onPress={() => void members.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 12 },
  words: { fontSize: 16, lineHeight: 24 },
  pills: { flexDirection: 'row', gap: 10 },
  runBy: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1 },
});
