import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { api, request } from '@/lib/api';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { hasSound } from './audio';
import { fetchRoom, useVoice, voice, type VoiceRoom } from './session';

type Participant = VoiceRoom['participants'][number];
const roomKey = (circleId: string) => ['circles', 'voice', circleId] as const;

/** The voice room on a circle's page: who is in it, and the door. */
export function VoiceRoomTab({
  circleId,
  circleName,
  isMember,
}: {
  circleId: string;
  circleName: string;
  isMember: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const client = useQueryClient();
  const session = useVoice();
  const here = session?.circleId === circleId ? session : null;
  const looked = useQuery({
    queryKey: roomKey(circleId),
    queryFn: () => fetchRoom(circleId),
    enabled: isMember && !here,
    // Somebody standing at the door gets no signals; those inside do.
    refetchInterval: 15_000,
  });
  const [chosen, setChosen] = useState<Participant | null>(null);
  const refresh = () => void client.invalidateQueries({ queryKey: roomKey(circleId) });

  const join = useMutation({
    mutationFn: () => voice.join(circleId, circleName),
    onError: sayError,
    onSettled: refresh,
  });
  const leave = useMutation({
    mutationFn: () => voice.leave(),
    onError: sayError,
    onSettled: refresh,
  });
  const mute = useMutation({
    mutationFn: (muted: boolean) => voice.setMuted(muted),
    onError: sayError,
  });
  const manage = useMutation({
    mutationFn: async ({ userId, remove }: { userId: string; remove: boolean }) => {
      const params = { params: { path: { circleId, userId } } };
      await request<unknown>(() =>
        remove
          ? api.DELETE('/v1/circles/{circleId}/voice/participants/{userId}', params)
          : api.POST('/v1/circles/{circleId}/voice/participants/{userId}/mute', params),
      );
      if (here) await voice.refresh();
    },
    onError: sayError,
    onSettled: refresh,
  });

  if (!isMember)
    return (
      <View style={styles.block}>
        <AppText color="textSecondary" align="center">
          {t('voice.membersOnly')}
        </AppText>
      </View>
    );
  const room = here?.room ?? looked.data;
  if (!room)
    return looked.isError ? (
      <Notice tone="error" message={t(errorKey(looked.error))} />
    ) : (
      <ActivityIndicator color={colors.primary} style={styles.block} />
    );

  const count = room.participants.length;
  return (
    <View style={styles.block}>
      <AppText variant="heading">{t('voice.count', { count, max: room.max })}</AppText>
      {count === 0 ? <AppText color="textSecondary">{t('voice.first')}</AppText> : null}

      <View style={styles.people}>
        {room.participants.map((p) => (
          <Pressable
            key={p.user.id}
            accessibilityRole={room.isAdmin && !p.isMe ? 'button' : undefined}
            accessibilityLabel={`${p.user.displayName}, ${t(p.isMuted ? 'voice.muted' : 'voice.speaking')}`}
            disabled={!room.isAdmin || p.isMe}
            onPress={() => setChosen(p)}
            style={styles.person}
          >
            <View
              style={[styles.ring, { borderColor: p.isMuted ? colors.border : colors.success }]}
            >
              <Avatar uri={p.user.photoUrl} name={p.user.displayName} size={60} />
            </View>
            <View
              style={[
                styles.mic,
                {
                  backgroundColor: p.isMuted ? colors.textSecondary : colors.success,
                  borderColor: colors.background,
                },
              ]}
            >
              <Ionicons name={p.isMuted ? 'mic-off' : 'mic'} size={13} color="#FFFFFF" />
            </View>
            <AppText variant="small" numberOfLines={1}>
              {p.isMe ? t('games.you') : p.user.displayName}
            </AppText>
          </Pressable>
        ))}
      </View>

      {here && !hasSound ? <Notice message={t('voice.noSound')} /> : null}
      {here ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              tight
              variant={here.muted ? 'secondary' : 'tonal'}
              icon={here.muted ? 'mic-off-outline' : 'mic-outline'}
              label={t(here.muted ? 'voice.unmute' : 'voice.mute')}
              onPress={() => mute.mutate(!here.muted)}
            />
          </View>
          <View style={styles.flex}>
            <Button
              tight
              variant="dangerSoft"
              icon="exit-outline"
              label={t('voice.leave')}
              onPress={() => leave.mutate()}
            />
          </View>
        </View>
      ) : room.available ? (
        <Button
          icon="mic-outline"
          label={t(count >= room.max ? 'voice.full' : 'voice.join')}
          disabled={count >= room.max}
          loading={join.isPending}
          onPress={() => join.mutate()}
        />
      ) : (
        <Notice message={t('voice.soon')} />
      )}

      {chosen ? (
        <ActionSheet
          title={chosen.user.displayName}
          onClose={() => setChosen(null)}
          actions={[
            !chosen.isMuted && {
              icon: 'mic-off-outline',
              label: t('voice.muteOther'),
              onPress: () => {
                setChosen(null);
                manage.mutate({ userId: chosen.user.id, remove: false });
              },
            },
            {
              icon: 'exit-outline',
              label: t('voice.remove'),
              danger: true,
              onPress: () => {
                setChosen(null);
                manage.mutate({ userId: chosen.user.id, remove: true });
              },
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14, paddingVertical: 16 },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  person: { width: 76, alignItems: 'center', gap: 6 },
  ring: { borderWidth: 3, borderRadius: 999 },
  mic: {
    position: 'absolute',
    top: 46,
    end: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
