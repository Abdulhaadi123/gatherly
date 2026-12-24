import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type Href, router, useIsFocused } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { fetchRoom, roomKey, useVoice, voice, voicePath } from './session';
import { useQuery } from '@/lib/query';

interface VoiceRoomTabProps {
  circleId: string;
  circleName: string;
  isMember: boolean;
}

/** The voice room on a circle's page: who is in it, and the door. */
export function VoiceRoomTab({ circleId, circleName, isMember }: VoiceRoomTabProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const client = useQueryClient();
  const session = useVoice();
  const shown = useIsFocused();
  const here = session?.circleId === circleId ? session : null;
  const looked = useQuery({
    queryKey: roomKey(circleId),
    queryFn: () => fetchRoom(circleId),
    enabled: isMember && !here,
    // Somebody standing at the door gets no signals; those inside do.
    refetchInterval: shown ? 15_000 : false,
  });
  const open = () => router.push(voicePath(circleId) as Href);
  const join = useMutation({
    mutationFn: () => voice.join(circleId, circleName),
    onSuccess: open,
    onError: sayError,
    onSettled: () => void client.invalidateQueries({ queryKey: roomKey(circleId) }),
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
  const full = count >= room.max;
  return (
    <View style={styles.block}>
      <AppText variant="heading">{t('voice.count', { count, max: room.max })}</AppText>
      {count === 0 ? <AppText color="textSecondary">{t('voice.first')}</AppText> : null}
      {room.participants.map(({ user }) => (
        <View key={user.id} style={styles.person}>
          <Avatar uri={user.photoUrl} name={user.displayName} size={44} />
          <AppText numberOfLines={1} style={styles.name}>
            {user.displayName}
          </AppText>
          <AppText color="textSecondary">{t('voice.joined')}</AppText>
        </View>
      ))}

      {here ? (
        <Button label={t('voice.back')} onPress={open} />
      ) : room.available ? (
        <Button
          label={t(full ? 'voice.full' : 'voice.join')}
          disabled={full}
          loading={join.isPending}
          onPress={() => join.mutate()}
        />
      ) : (
        <Notice message={t('voice.soon')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14, paddingVertical: 16 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1 },
});
