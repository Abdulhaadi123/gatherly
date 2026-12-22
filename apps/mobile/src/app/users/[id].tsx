import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useOpenChat } from '@/features/chat/queries';
import { RelationshipAction } from '@/features/friends/components';
import {
  REPORT_REASONS,
  type ReportReason,
  reportUser,
  useBlock,
  usePublicProfile,
  useRemoveConnection,
} from '@/features/friends/queries';
import { ProfileAbout, ProfileHero } from '@/features/profile/components';
import { SaveButton } from '@/features/saved/SaveButton';
import { useTheme } from '@/theme/theme';

/** Someone else's profile, with Connect / Block / Report. */
export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const profile = usePublicProfile(id);
  const block = useBlock();
  const openChat = useOpenChat();
  const remove = useRemoveConnection();
  const [reporting, setReporting] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const data = profile.data;

  function menu() {
    if (!data) return;
    Alert.alert(data.displayName, undefined, [
      ...(data.relationship.state === 'connected'
        ? [
            {
              text: t('friends.remove'),
              onPress: () => remove.mutate(data.relationship.connectionId!),
            },
          ]
        : []),
      { text: t('users.report'), onPress: () => setReporting(true) },
      {
        text: t('users.block'),
        style: 'destructive',
        onPress: () =>
          Alert.alert(t('users.blockTitle', { name: data.displayName }), t('users.blockBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('users.block'),
              style: 'destructive',
              onPress: () => block.mutate(data.id, { onSuccess: () => router.back() }),
            },
          ]),
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }

  async function report(reason: ReportReason) {
    try {
      await reportUser(id, reason);
      setNotice({ tone: 'success', message: t('users.reported') });
    } catch (e) {
      setNotice({ tone: 'error', message: t(errorKey(e)) });
    }
  }

  const main = data?.photos.find((p) => p.isMain) ?? data?.photos[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <ProfileHero uri={main?.url ?? null} name={data?.displayName ?? ''}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
            style={[
              styles.round,
              shadow.card,
              { top: insets.top + 8, start: 16, backgroundColor: colors.surface },
            ]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          {data ? (
            <SaveButton
              kind="person"
              targetId={data.id}
              style={[
                styles.round,
                shadow.card,
                { top: insets.top + 8, end: 76, backgroundColor: colors.surface },
              ]}
            />
          ) : null}
          {data ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('users.more')}
              onPress={menu}
              style={[
                styles.round,
                shadow.card,
                { top: insets.top + 8, end: 16, backgroundColor: colors.surface },
              ]}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
            </Pressable>
          ) : null}
        </ProfileHero>

        <View style={{ paddingHorizontal: layout.screenPadding, gap: 16, paddingTop: 20 }}>
          {profile.isError ? <Notice tone="error" message={t('users.notFound')} /> : null}
          {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

          {data ? (
            <>
              <View style={{ gap: 4 }}>
                <View style={styles.nameRow}>
                  <AppText variant="title" style={{ flex: 1 }}>
                    {data.displayName}
                    {data.ageRange ? (
                      <AppText
                        variant="body"
                        color="textSecondary"
                      >{`  · ${data.ageRange}`}</AppText>
                    ) : null}
                  </AppText>
                  {data.isPhotoVerified ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                  ) : null}
                </View>
                <AppText variant="body" color="textSecondary">
                  {[
                    data.city,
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

              <RelationshipAction userId={data.id} relationship={data.relationship} />
              {data.relationship.state === 'connected' ? (
                <Button
                  icon="chatbubble-ellipses-outline"
                  variant="secondary"
                  label={t('chat.message')}
                  loading={openChat.isPending}
                  onPress={() => openChat.mutate({ kind: 'direct', refId: data.id })}
                />
              ) : null}
              <ProfileAbout
                bio={data.bio}
                university={data.university}
                workplace={data.workplace}
                teach={data.teach}
                learn={data.learn}
                prompts={data.prompts}
                interests={data.interests}
              />
            </>
          ) : null}

          {profile.isError ? (
            <Button label={t('common.back')} variant="secondary" onPress={() => router.back()} />
          ) : null}
        </View>
      </ScrollView>

      <ChoiceSheet
        visible={reporting}
        title={t('users.reportTitle')}
        options={REPORT_REASONS.map((r) => ({ id: r, label: t(`users.reasons.${r}`) }))}
        selected={[]}
        max={1}
        onChange={(s) => s[0] && void report(s[0] as ReportReason)}
        onClose={() => setReporting(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  round: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
