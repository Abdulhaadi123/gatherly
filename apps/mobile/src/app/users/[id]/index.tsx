import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { useOpenChat } from '@/features/chat/queries';
import { LeaderStory, LedCircles } from '@/features/circles/LedCircles';
import { RelationshipAction } from '@/features/friends/components';
import { MemberMenu } from '@/features/friends/MemberMenu';
import { usePublicProfile } from '@/features/friends/queries';
import { MadePlans } from '@/features/plans/MadePlans';
import {
  AboutCard,
  ActivityRow,
  ChipSection,
  ProfileFacts,
  ProfileHero,
  PromptCard,
} from '@/features/profile/components';
import { useMe } from '@/features/profile/queries';
import { SaveButton } from '@/features/saved/SaveButton';
import { Badges } from '@/features/trust/Badges';
import { TrustCard } from '@/features/trust/TrustCard';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';

/** Someone else's profile: photo, trust score, about, skills, prompts and photos, with Connect and Message. */
export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const profile = usePublicProfile(id);
  const openChat = useOpenChat();
  const [choosing, setChoosing] = useState(false);

  const data = profile.data;
  // Opened from my own post or plan: there is nobody to save, connect with or write to.
  const isMe = useMe().data?.id === id;

  function message() {
    if (!data) return;
    if (data.relationship.state === 'connected')
      openChat.mutate({ kind: 'direct', refId: data.id });
    else Alert.alert(t('chat.message'), t('users.connectFirst', { name: data.displayName }));
  }

  const main = data?.photos.find((p) => p.isMain) ?? data?.photos[0];
  const more = data?.photos.filter((p) => p.id !== main?.id) ?? [];
  const work = data ? [data.university, data.workplace].filter(Boolean).join(' · ') : '';
  const round = [styles.round, shadow.card, { backgroundColor: colors.surface }];

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ProfileHero
          look="scrim"
          uri={main?.url ?? null}
          name={data?.displayName ?? ''}
          ageRange={data?.ageRange}
          city={data?.city}
          verified={data?.isPhotoVerified}
          trust={data?.trust}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
            style={[round, { start: 16 }]}
          >
            <Ionicons
              name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
              size={22}
              color={colors.text}
            />
          </Pressable>
          {data && !isMe ? (
            <SaveButton kind="person" targetId={data.id} style={[...round, { end: 76 }]} />
          ) : null}
          {data && !isMe ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('users.more')}
              onPress={() => setChoosing(true)}
              style={[round, { end: 16 }]}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
            </Pressable>
          ) : null}
        </ProfileHero>

        <View style={[styles.body, { paddingHorizontal: layout.screenPadding }]}>
          {profile.isError ? <Notice tone="error" message={t('users.notFound')} /> : null}

          {data ? (
            <>
              <Badges badges={data.badges} adminOf={data.adminOf} ranking={data.ranking} />
              <TrustCard userId={data.id} trust={data.trust} />
              <LeaderStory name={data.displayName} circles={data.leads} />

              {data.bio ? <AboutCard text={data.bio} detail={work || undefined} /> : null}
              <ChipSection tone="skill" title={t('profile.canTeach')} items={data.teach} />
              <ChipSection tone="learn" title={t('profile.wantToLearn')} items={data.learn} />
              <ChipSection tone="interest" title={t('profile.interests')} items={data.interests} />
              {data.prompts.map((p) => (
                <PromptCard key={p.question} question={p.question} answer={p.answer} />
              ))}
              {more.map((photo) => (
                <Image
                  key={photo.id}
                  source={mediaSource(photo.url)}
                  style={[styles.photo, { borderRadius: radius.lg }]}
                  contentFit="cover"
                  transition={200}
                  accessibilityLabel={data.displayName}
                />
              ))}
              <MadePlans userId={data.id} />
              <ActivityRow href={`/users/${data.id}/activity` as Href} />
              <ProfileFacts
                city={data.city}
                ageRange={data.ageRange}
                memberSince={data.memberSince}
              />
              <LedCircles circles={data.leads} />
            </>
          ) : null}

          {profile.isError ? (
            <Button label={t('common.back')} variant="secondary" onPress={() => router.back()} />
          ) : null}
        </View>
      </ScrollView>

      {data && !isMe ? (
        <View
          style={[
            styles.bar,
            {
              backgroundColor: colors.surface,
              paddingBottom: insets.bottom + 12,
              paddingHorizontal: layout.screenPadding,
            },
          ]}
        >
          <View style={styles.flex}>
            <RelationshipAction userId={data.id} relationship={data.relationship} />
          </View>
          {data.relationship.state === 'request_received' ? null : (
            <View style={styles.flex}>
              <Button
                icon="chatbubble-ellipses-outline"
                variant="secondary"
                label={t('chat.message')}
                loading={openChat.isPending}
                onPress={message}
              />
            </View>
          )}
        </View>
      ) : null}

      {choosing && data ? <MemberMenu person={data} onClose={() => setChoosing(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: { paddingBottom: 24 },
  round: {
    top: 12,
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { gap: 16, paddingTop: 16 },
  photo: { width: '100%', aspectRatio: 0.82 },
  bar: { flexDirection: 'row', gap: 10, paddingTop: 12 },
});
