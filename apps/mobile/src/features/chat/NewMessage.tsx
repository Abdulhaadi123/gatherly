import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { useFriends } from '@/features/friends/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { useChats, useOpenChat } from './queries';

/** Start a chat: a friend, a new group, or one of my circles and events. */
export function NewMessage() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const friends = useFriends();
  const circles = useChats('circles');
  const events = useChats('events');
  const open = useOpenChat();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase();
  const matches = (name: string) => name.toLocaleLowerCase().includes(needle);
  const people = flattenPages(friends.data).filter((c) => matches(c.user.displayName));
  const rooms = [...flattenPages(circles.data), ...flattenPages(events.data)].filter((r) =>
    matches(r.title),
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('chat.newMessage')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <TextField label={t('chat.search')} value={query} onChangeText={setQuery} />
        <Button
          icon="people-outline"
          variant="tonal"
          label={t('chat.newGroup')}
          onPress={() => router.push('/chats/new-group' as Href)}
        />
        <AppText variant="heading">{t('chat.tabs.people')}</AppText>
        {people.length === 0 ? (
          <AppText color="textSecondary">{t('chat.noFriends')}</AppText>
        ) : (
          <RowGroup>
            {people.map((c, index) => (
              <ListRow
                key={c.user.id}
                leading={<Avatar uri={c.user.photoUrl} name={c.user.displayName} size={40} />}
                title={c.user.displayName}
                last={index === people.length - 1}
                onPress={() => open.mutate({ kind: 'direct', refId: c.user.id })}
              />
            ))}
          </RowGroup>
        )}
        {rooms.length > 0 ? (
          <>
            <AppText variant="heading">{t('chat.groupsAndEvents')}</AppText>
            <RowGroup>
              {rooms.map((room, index) => (
                <ListRow
                  key={`${room.kind}:${room.refId}`}
                  leading={<Avatar uri={room.imageUrl} name={room.title} size={40} />}
                  title={room.title}
                  subtitle={t(`chat.kind.${room.kind}`)}
                  last={index === rooms.length - 1}
                  onPress={() =>
                    room.kind !== 'group' && open.mutate({ kind: room.kind, refId: room.refId })
                  }
                />
              ))}
            </RowGroup>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14 },
});
