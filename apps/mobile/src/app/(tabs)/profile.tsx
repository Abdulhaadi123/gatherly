import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { ProfileAbout, ProfileHero } from '@/features/profile/components';
import { useMe } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';

/** My profile: big photo, name, quick actions, completion card, then what others will see. */
export default function ProfileScreen() {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const data = me.data;

  const main = data?.photos.find((p) => p.isMain) ?? data?.photos[0];
  const bottom = layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 16;

  if (!data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {me.isError ? (
          <Notice tone="error" message={t('errors.network')} />
        ) : (
          <AppText color="textSecondary">…</AppText>
        )}
        {me.isError ? <Button label={t('common.retry')} onPress={() => void me.refetch()} /> : null}
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: bottom }}
      refreshControl={
        <RefreshControl
          refreshing={me.isRefetching}
          onRefresh={() => void me.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <ProfileHero uri={main?.url ?? null} name={data.displayName}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings.title')}
          onPress={() => router.push('/settings')}
          style={[
            styles.gear,
            shadow.card,
            { top: insets.top + 8, backgroundColor: colors.surface },
          ]}
        >
          <Ionicons name="settings-outline" size={22} color={colors.text} />
        </Pressable>
      </ProfileHero>

      <View style={[styles.body, { paddingHorizontal: layout.screenPadding }]}>
        <View style={styles.nameBlock}>
          <View style={styles.nameRow}>
            <AppText variant="title" style={styles.flex}>
              {data.displayName}
              {data.ageRange ? (
                <AppText variant="body" color="textSecondary">{`  · ${data.ageRange}`}</AppText>
              ) : null}
            </AppText>
            {data.isPhotoVerified ? (
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={colors.primary}
                accessibilityLabel={t('profile.verified')}
              />
            ) : null}
          </View>
          <AppText variant="body" color="textSecondary">
            {[
              data.city
                ? data.language === 'ar'
                  ? (data.city.nameAr ?? data.city.name)
                  : data.city.name
                : null,
              data.hostRating.count > 0
                ? t('profile.rating', {
                    rating: data.hostRating.average.toFixed(1),
                    count: data.hostRating.count,
                  })
                : t('profile.newNoRatings'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>

        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button label={t('profile.editProfile')} onPress={() => router.push('/profile/edit')} />
          </View>
          <View style={styles.flex}>
            <Button
              label={t('profile.addFriends')}
              variant="secondary"
              onPress={() => router.push('/profile/add-friends')}
            />
          </View>
        </View>

        {!data.isPhotoVerified ? (
          <Card style={styles.verify}>
            <Ionicons name="shield-checkmark-outline" size={26} color={colors.primary} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{t('profile.verifyTitle')}</AppText>
              <AppText variant="caption" color="textSecondary">
                {t('profile.verifySoon')}
              </AppText>
            </View>
          </Card>
        ) : null}

        {data.completion.percent < 100 ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile/edit')}>
            <Card style={styles.completion}>
              <View style={styles.flex}>
                <AppText variant="heading">{t('profile.shine')}</AppText>
                {data.completion.nextStep ? (
                  <AppText variant="caption" color="textSecondary">
                    {t('profile.next', { step: t(`profile.steps.${data.completion.nextStep}`) })}
                  </AppText>
                ) : null}
                <View style={[styles.bar, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.barFill,
                      { backgroundColor: colors.primary, width: `${data.completion.percent}%` },
                    ]}
                  />
                </View>
              </View>
              <AppText variant="title" color="primary">{`${data.completion.percent}%`}</AppText>
            </Card>
          </Pressable>
        ) : null}

        <RowGroup>
          <ListRow
            icon="bookmark-outline"
            title={t('saved.title')}
            onPress={() => router.push('/saved' as Href)}
          />
          <ListRow
            icon="albums-outline"
            title={t('myContent.title')}
            onPress={() => router.push('/my-content' as Href)}
          />
          <ListRow
            icon="time-outline"
            title={t('activity.title')}
            onPress={() => router.push('/activity' as Href)}
            last
          />
        </RowGroup>

        <ProfileAbout
          bio={data.bio}
          university={data.university}
          workplace={data.workplace}
          teach={data.teach.map((s) => s.name)}
          learn={data.learn.map((s) => s.name)}
          prompts={data.prompts}
          interests={data.interests.map((i) => i.name)}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  flex: { flex: 1 },
  gear: {
    position: 'absolute',
    end: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { gap: 16, paddingTop: 20 },
  nameBlock: { gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', gap: 12 },
  verify: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  completion: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: { height: 6, borderRadius: 3, marginTop: 10, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
});
