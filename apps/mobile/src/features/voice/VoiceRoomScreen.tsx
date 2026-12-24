import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Notice } from '@/components/ui/Notice';
import { clockOf } from '@/features/chat/logic';
import { api, request } from '@/lib/api';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { hasSound } from './audio';
import { roomKey, useVoice, voice, type VoiceRoom, type VoiceSession } from './session';

type Participant = VoiceRoom['participants'][number];

/** The room itself, over the whole screen. Going back leaves the talk running. */
export function VoiceRoomScreen({ circleId }: { circleId: string }) {
  const { colors } = useTheme();
  const session = useVoice();
  const here = session?.circleId === circleId ? session : null;
  const outside = here === null;

  // Nothing to show to somebody who is not (or no longer) in it.
  useEffect(() => {
    if (outside) minimise(circleId);
  }, [outside, circleId]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {here ? <Room session={here} /> : null}
    </View>
  );
}

const minimise = (circleId: string) =>
  router.canGoBack() ? router.back() : router.replace(`/circles/${circleId}?tab=voice` as Href);

function Room({ session }: { session: VoiceSession }) {
  const { circleId, room } = session;
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const [chosen, setChosen] = useState<Participant | null>(null);
  const refresh = () => void client.invalidateQueries({ queryKey: roomKey(circleId) });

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
      await voice.refresh();
    },
    onError: sayError,
  });
  const act = (remove: boolean) => {
    if (chosen) manage.mutate({ userId: chosen.user.id, remove });
    setChosen(null);
  };

  return (
    <>
      <View style={[styles.top, { paddingTop: insets.top + 12, borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('voice.minimise')}
          onPress={() => minimise(circleId)}
          style={[styles.down, { backgroundColor: colors.surface }]}
        >
          <Ionicons name="chevron-down" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.flex}>
          <AppText variant="heading" align="center" numberOfLines={1} accessibilityRole="header">
            {t('voice.room', { name: session.circleName })}
          </AppText>
          <TimeLeft
            inside={t('voice.inside', { count: room.participants.length, max: room.max })}
            until={session.until}
          />
        </View>
        <View style={styles.balance} />
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.people}>
        {room.participants.map((p) => (
          <PersonCard
            key={p.user.id}
            person={p}
            onPress={room.isAdmin && !p.isMe ? () => setChosen(p) : undefined}
          />
        ))}
        {hasSound ? null : (
          <View style={styles.note}>
            <Notice message={t('voice.noSound')} />
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.dock,
          {
            backgroundColor: colors.dock,
            borderRadius: radius.xl,
            marginBottom: insets.bottom + 18,
          },
        ]}
      >
        <Round
          icon={session.muted ? 'mic-off' : 'mic'}
          label={t(session.muted ? 'voice.unmute' : 'voice.mute')}
          onPress={() => mute.mutate(!session.muted)}
        />
        <Round
          icon={session.speaker ? 'volume-high' : 'volume-mute'}
          label={t('voice.speaker')}
          on={session.speaker}
          onPress={() => voice.setSpeaker(!session.speaker)}
        />
        <Round icon="call" label={t('voice.leave')} leaves onPress={() => leave.mutate()} />
      </View>

      {chosen ? (
        <ActionSheet
          title={chosen.user.displayName}
          onClose={() => setChosen(null)}
          actions={[
            !chosen.isMuted && {
              icon: 'mic-off-outline',
              label: t('voice.muteOther'),
              onPress: () => act(false),
            },
            {
              icon: 'exit-outline',
              label: t('voice.remove'),
              danger: true,
              onPress: () => act(true),
            },
          ]}
        />
      ) : null}
    </>
  );
}

/** Its own component, so that a second passing draws one line again and not the whole room. */
function TimeLeft({ inside, until }: { inside: string; until: number }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = t('voice.left', { time: clockOf(Math.max(0, until - now)) });
  return (
    <AppText variant="caption" color="textSecondary" align="center" numberOfLines={1}>
      {`${inside} · ${left}`}
    </AppText>
  );
}

function PersonCard({ person, onPress }: { person: Participant; onPress?: () => void }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const { user, isMe, isMuted, isHost } = person;
  const name = isMe ? t('voice.you', { name: user.displayName }) : user.displayName;
  const role = t(isHost ? 'voice.host' : 'voice.joined');
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${name}, ${role}, ${t(isMuted ? 'voice.muted' : 'voice.speaking')}`}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.person,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.lg,
        },
      ]}
    >
      <View>
        <Avatar uri={user.photoUrl} name={user.displayName} size={70} />
        {isMuted ? (
          <View style={[styles.off, { backgroundColor: colors.danger }]}>
            <Ionicons name="mic-off" size={15} color={colors.textOnPrimary} />
          </View>
        ) : null}
      </View>
      <View>
        <AppText variant="bodyStrong" align="center" numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="caption" color="textSecondary" align="center">
          {role}
        </AppText>
      </View>
    </Pressable>
  );
}

function Round({
  icon,
  label,
  onPress,
  on = false,
  leaves = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  /** Lit up: it is switched on. */
  on?: boolean;
  /** The receiver lying down, in red. */
  leaves?: boolean;
}) {
  const { colors } = useTheme();
  const ground = leaves ? colors.danger : on ? colors.dockLit : colors.dockButton;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={leaves ? undefined : { selected: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: ground, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons
        name={icon}
        size={24}
        color={on ? colors.dock : colors.textOnPrimary}
        style={leaves ? styles.lying : null}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  down: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  // As wide as the arrow, so that the name stands in the middle.
  balance: { width: 42 },
  people: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  person: {
    width: 164,
    height: 178,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 22,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  off: {
    position: 'absolute',
    end: -4,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { width: '100%' },
  dock: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginHorizontal: 16,
    paddingVertical: 14,
  },
  round: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lying: { transform: [{ rotate: '135deg' }] },
});
