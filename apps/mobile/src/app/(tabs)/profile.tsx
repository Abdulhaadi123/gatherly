import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { CreateButton } from '@/components/CreateButton';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { useStatusBarShade } from '@/components/ui/StatusBarShade';
import { LeaderStory, LedCircles } from '@/features/circles/LedCircles';
import { useMeetStatus } from '@/features/meet/queries';
import { TravelSheet } from '@/features/meet/TravelSheet';
import { CompletionCard } from '@/features/profile/CompletionCard';
import { MadePlans } from '@/features/plans/MadePlans';
import {
  AboutCard,
  ActivityRow,
  ChipSection,
  ProfileFacts,
  ProfileHero,
  PromptCard,
  PROFILE_HERO_RATIO,
} from '@/features/profile/components';
import { useMe } from '@/features/profile/queries';
import { usePublicProfile } from '@/features/friends/queries';
import { Badges } from '@/features/trust/Badges';
import { TrustCard } from '@/features/trust/TrustCard';
import { useTheme } from '@/theme/theme';

/** The buttons sit on the photo, whatever the theme. */
const ON_PHOTO = '#FFFFFF';

/** My profile: big photo and name, quick actions, completion, counters, then what others will see. */
export default function ProfileScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const statusBar = useStatusBarShade((width) => width / PROFILE_HERO_RATIO);
  const me = useMe();
  const data = me.data;
  const meet = useMeetStatus().data;
  // What others see of me: the badges are worked out there.
  const shown = usePublicProfile(data?.id ?? '', !!data).data;
  const [travelling, setTravelling] = useState(false);

  const main = data?.photos.find((p) => p.isMain) ?? data?.photos[0];
  const bottom = layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 80;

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

  const city = data.city
    ? data.language === 'ar'
      ? (data.city.nameAr ?? data.city.name)
      : data.city.name
    : null;
  const work = [data.university, data.workplace].filter(Boolean).join(' · ');

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom }}
        {...statusBar.scrollProps}
        refreshControl={
          <RefreshControl
            refreshing={me.isRefetching}
            onRefresh={() => void me.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <ProfileHero
          look="fade"
          uri={main?.url ?? null}
          name={data.displayName}
          ageRange={data.ageRange}
          city={city}
          verified={data.isPhotoVerified}
          trust={{ average: data.trustScore, count: data.trustCount }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('meet.travel.title')}
            accessibilityState={{ selected: !!meet?.travel }}
            onPress={() => setTravelling(true)}
            style={[styles.gear, styles.beside, { top: insets.top + 8 }]}
          >
            <Ionicons
              name={meet?.travel ? 'airplane' : 'airplane-outline'}
              size={22}
              color={ON_PHOTO}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('settings.title')}
            onPress={() => router.push('/settings')}
            style={[styles.gear, { top: insets.top + 8 }]}
          >
            <Ionicons name="settings-outline" size={22} color={ON_PHOTO} />
          </Pressable>
        </ProfileHero>

        <View style={[styles.body, { paddingHorizontal: layout.screenPadding }]}>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button
                icon="create-outline"
                label={t('profile.editProfile')}
                onPress={() => router.push('/profile/edit')}
              />
            </View>
            <View style={styles.flex}>
              <Button
                icon="people-outline"
                variant="muted"
                label={t('profile.addFriends')}
                onPress={() => router.push('/profile/add-friends')}
              />
            </View>
          </View>
          {!data.isPhotoVerified ? (
            <Button
              compact
              variant="muted"
              label={t('profile.verifyTitle')}
              onPress={() => router.push('/verify')}
            />
          ) : null}

          <Button
            compact
            variant="muted"
            icon="eye-outline"
            label={t(meet?.plus ? 'meet.viewers.title' : 'meet.viewers.button')}
            onPress={() => router.push('/meet/viewers')}
          />

          {shown ? (
            <Badges badges={shown.badges} adminOf={shown.adminOf} ranking={shown.ranking} />
          ) : null}

          <CompletionCard completion={data.completion} />

          <Card style={styles.stats}>
            {(['meetups', 'plansCreated', 'circles'] as const).map((key, index) => (
              <View
                key={key}
                style={[
                  styles.stat,
                  index > 0 && { borderStartWidth: 1, borderStartColor: colors.border },
                ]}
              >
                <AppText variant="title">{data.stats[key]}</AppText>
                <AppText variant="caption" color="textSecondary" align="center">
                  {t(`profile.stats.${key}`)}
                </AppText>
              </View>
            ))}
          </Card>

          {data.trustCount > 0 ? (
            <TrustCard
              userId={data.id}
              trust={{
                average: data.trustScore,
                count: data.trustCount,
                mine: null,
                canRate: false,
              }}
            />
          ) : (
            <Card elevated>
              <AppText variant="bodyStrong">{t('trust.noScores')}</AppText>
            </Card>
          )}
          {shown ? <LeaderStory name={data.displayName} circles={shown.leads} /> : null}

          {data.bio ? <AboutCard text={data.bio} detail={work || undefined} /> : null}
          <ChipSection
            tone="interest"
            title={t('profile.interests')}
            items={data.interests.map((i) => i.name)}
          />
          <ChipSection
            tone="skill"
            title={t('profile.canTeach')}
            items={data.teach.map((s) => s.name)}
          />
          <ChipSection
            tone="learn"
            title={t('profile.wantToLearn')}
            items={data.learn.map((s) => s.name)}
          />
          {data.prompts.map((p) => (
            <PromptCard key={p.questionId} question={p.question} answer={p.answer} />
          ))}

          <MadePlans userId={data.id} />
          <ActivityRow href={'/profile/activity' as Href} />
          <ProfileFacts city={city} ageRange={data.ageRange} memberSince={data.memberSince} />
          {shown ? <LedCircles circles={shown.leads} /> : null}
        </View>
      </ScrollView>
      {statusBar.shade}
      <CreateButton />
      <TravelSheet visible={travelling} onClose={() => setTravelling(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  flex: { flex: 1 },
  gear: {
    position: 'absolute',
    top: 0,
    end: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 18, 28, 0.55)',
  },
  beside: { end: 72 },
  body: { gap: 16, paddingTop: 12 },
  actions: { flexDirection: 'row', gap: 10 },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
});
