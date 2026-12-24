import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { useFriends } from '@/features/friends/queries';
import { useMe } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { chatSource, MAX_GROUP_MEMBERS, MUTE_HOURS } from './logic';
import {
  useAddMembers,
  useChat,
  useChatMembers,
  useMute,
  useRemoveMember,
  useRenameGroup,
} from './queries';

/** About a chat: where it belongs, who is in it, muting, and (in a group) managing people. */
export function ChatInfo({ chatId }: { chatId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const chat = useChat(chatId);
  const members = useChatMembers(chatId);
  const me = useMe().data;
  const friends = useFriends();
  const mute = useMute(chatId);
  const rename = useRenameGroup(chatId);
  const add = useAddMembers(chatId);
  const remove = useRemoveMember(chatId);
  const [name, setName] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'mute' | 'add' | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const detail = chat.data;

  if (!detail) {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
        <ScreenHeader title={t('chat.info')} />
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      </View>
    );
  }

  const group = detail.kind === 'group';
  const source = detail.kind === 'group' ? null : detail.kind;
  const inside = new Set(members.data?.items.map((m) => m.user.id));
  const addable = flattenPages(friends.data)
    .filter((c) => !inside.has(c.user.id))
    .map((c) => ({ id: c.user.id, label: c.user.displayName }));

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <ScreenHeader title={t('chat.info')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.center}>
          <Avatar uri={detail.imageUrl} name={detail.title} size={84} />
          <AppText variant="title" align="center">
            {detail.title}
          </AppText>
        </View>

        {source ? (
          <Button
            variant="secondary"
            label={t(`chat.open.${source}`)}
            onPress={() => router.push(chatSource(source, detail.refId) as Href)}
          />
        ) : null}

        <Button
          variant="secondary"
          icon={detail.muted ? 'notifications-outline' : 'notifications-off-outline'}
          label={t(detail.muted ? 'chat.unmute' : 'chat.mute')}
          onPress={() =>
            detail.muted ? mute.mutate(null, { onError: sayError }) : setSheet('mute')
          }
        />

        {group && detail.isAdmin ? (
          <View style={styles.block}>
            <TextField
              label={t('chat.groupName')}
              value={name ?? detail.title}
              onChangeText={setName}
              maxLength={60}
            />
            {name !== null && name.trim() && name.trim() !== detail.title ? (
              <Button
                label={t('common.save')}
                loading={rename.isPending}
                onPress={() =>
                  rename.mutate(name.trim(), {
                    onSuccess: () => setName(null),
                    onError: sayError,
                  })
                }
              />
            ) : null}
          </View>
        ) : null}

        {detail.kind !== 'direct' ? (
          <View style={styles.block}>
            <AppText variant="heading">{t('chat.members', { count: detail.memberCount })}</AppText>
            <RowGroup>
              {(members.data?.items ?? []).map((member, index, all) => (
                <ListRow
                  key={member.user.id}
                  title={member.user.displayName}
                  subtitle={
                    member.isAdmin ? t(group ? 'circles.admin' : 'chat.role.host') : undefined
                  }
                  last={index === all.length - 1}
                  onPress={() => {
                    const mine = member.user.id === me?.id;
                    Alert.alert(member.user.displayName, undefined, [
                      { text: t('common.cancel'), style: 'cancel' },
                      {
                        text: t('chat.viewProfile'),
                        onPress: () => router.push(`/users/${member.user.id}` as Href),
                      },
                      ...(group && detail.isAdmin && !mine
                        ? [
                            {
                              text: t('chat.removeMember'),
                              style: 'destructive' as const,
                              onPress: () => remove.mutate(member.user.id, { onError: sayError }),
                            },
                          ]
                        : []),
                    ]);
                  }}
                />
              ))}
            </RowGroup>
            {group && detail.isAdmin && detail.memberCount < MAX_GROUP_MEMBERS ? (
              <Button
                variant="secondary"
                icon="person-add-outline"
                label={t('chat.addPeople')}
                onPress={() => setSheet('add')}
              />
            ) : null}
          </View>
        ) : null}

        {group && me ? (
          <Button
            variant="secondary"
            icon="exit-outline"
            label={t('chat.leave')}
            onPress={() =>
              Alert.alert(t('chat.leaveTitle'), t('chat.leaveBody'), [
                { text: t('common.cancel'), style: 'cancel' },
                {
                  text: t('chat.leave'),
                  style: 'destructive',
                  onPress: () =>
                    remove.mutate(me.id, {
                      onSuccess: () => router.dismissTo('/(tabs)/chat' as Href),
                      onError: sayError,
                    }),
                },
              ])
            }
          />
        ) : null}
      </ScrollView>

      <ChoiceSheet
        visible={sheet === 'mute'}
        title={t('chat.muteFor')}
        options={MUTE_HOURS.map((h) => ({ id: String(h), label: t(`chat.muteHours.${h}`) }))}
        selected={[]}
        onChange={([hours]) => hours && mute.mutate(Number(hours), { onError: sayError })}
        onClose={() => setSheet(null)}
      />
      <ChoiceSheet
        visible={sheet === 'add'}
        title={t('chat.addPeople')}
        options={addable}
        selected={picked}
        max={MAX_GROUP_MEMBERS - 1}
        onChange={setPicked}
        onClose={() => {
          setSheet(null);
          if (picked.length === 0) return;
          add.mutate(picked, { onSuccess: () => setPicked([]), onError: sayError });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  spinner: { margin: 32 },
  content: { gap: 14 },
  center: { alignItems: 'center', gap: 10 },
  block: { gap: 10 },
});
