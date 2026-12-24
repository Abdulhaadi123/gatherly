import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionLabel } from '@/components/ui/rows';
import { AvatarRow, PersonRow } from '@/features/friends/components';
import { useFriends } from '@/features/friends/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { useChats, useOpenChat } from './queries';

/** Start a chat: a friend, a new group, or an event or plan I am part of. */
export function NewMessage() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const friends = useFriends();
  const events = useChats('events');
  const open = useOpenChat();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase();
  const matches = (name: string) => name.toLocaleLowerCase().includes(needle);
  const people = flattenPages(friends.data).filter((c) => matches(c.user.displayName));
  const rooms = flattenPages(events.data).filter((r) => matches(r.title));

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <View style={[styles.header, { paddingHorizontal: layout.screenPadding }]}>
        <AppText variant="title" accessibilityRole="header" style={styles.flex}>
          {t('chat.newMessage')}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.back()}>
          <AppText variant="bodyStrong" color="primary">
            {t('common.cancel')}
          </AppText>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={t('chat.search')}
          hideLabel
          placeholder={t('chat.search')}
          icon="search"
          autoFocus
          value={query}
          onChangeText={setQuery}
        />
        <View style={styles.start}>
          <Button
            compact
            variant="secondary"
            icon="add"
            label={t('chat.newGroup')}
            onPress={() => router.push('/chats/new-group' as Href)}
          />
        </View>
        <SectionLabel>{t('chat.tabs.people')}</SectionLabel>
        {people.length === 0 ? (
          <AppText color="textSecondary">{t('chat.noFriends')}</AppText>
        ) : (
          people.map((c) => (
            <Pressable
              key={c.user.id}
              accessibilityRole="button"
              accessibilityLabel={c.user.displayName}
              onPress={() => open.mutate({ kind: 'direct', refId: c.user.id })}
            >
              <PersonRow user={c.user} linkToProfile={false} />
            </Pressable>
          ))
        )}
        {rooms.length > 0 ? (
          <>
            <SectionLabel>{t('chat.tabs.events')}</SectionLabel>
            {rooms.map((room) => (
              <Pressable
                key={`${room.kind}:${room.refId}`}
                accessibilityRole="button"
                accessibilityLabel={room.title}
                onPress={() =>
                  room.kind !== 'group' && open.mutate({ kind: room.kind, refId: room.refId })
                }
              >
                <AvatarRow
                  name={room.title}
                  imageUrl={room.imageUrl}
                  detail={t(`chat.kind.${room.kind}`)}
                />
              </Pressable>
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  content: { gap: 4 },
  start: { alignItems: 'flex-start', marginTop: 8 },
});
