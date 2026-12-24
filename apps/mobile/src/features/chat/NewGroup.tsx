import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { PersonRow } from '@/features/friends/components';
import { useFriends } from '@/features/friends/queries';
import { useMe } from '@/features/profile/queries';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { MAX_GROUP_MEMBERS } from './logic';
import { useCreateGroup } from './queries';

/** A name and the friends to put in. Only connections in my city can be added. */
export function NewGroup() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const friends = useFriends();
  const city = useMe().data?.city;
  const create = useCreateGroup();
  const [title, setTitle] = useState('');
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const needle = query.trim().toLocaleLowerCase();
  const people = flattenPages(friends.data).filter((c) =>
    c.user.displayName.toLocaleLowerCase().includes(needle),
  );

  function toggle(id: string) {
    setProblem(null);
    setChosen((ids) =>
      ids.includes(id)
        ? ids.filter((x) => x !== id)
        : ids.length < MAX_GROUP_MEMBERS - 1
          ? [...ids, id]
          : ids,
    );
  }

  function submit() {
    create.mutate(
      { title: title.trim(), memberIds: chosen },
      {
        onSuccess: ({ conversationId }) => router.replace(`/chats/${conversationId}` as Href),
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <ScreenHeader title={t('chat.group.heading')} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={t('chat.groupName')}
          hideLabel
          placeholder={t('chat.groupName')}
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            setProblem(null);
          }}
          maxLength={60}
        />
        <AppText color="textSecondary">
          {t('chat.group.rule', {
            city: city ? cityName(city) : '',
            count: chosen.length,
            max: MAX_GROUP_MEMBERS - 1,
          })}
        </AppText>
        <TextField
          label={t('chat.group.searchFriends')}
          hideLabel
          placeholder={t('chat.group.searchFriends')}
          value={query}
          onChangeText={setQuery}
        />
        {people.length === 0 ? (
          <AppText color="textSecondary">{t('chat.noFriends')}</AppText>
        ) : (
          people.map((c) => {
            const checked = chosen.includes(c.user.id);
            return (
              <Pressable
                key={c.user.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={c.user.displayName}
                onPress={() => toggle(c.user.id)}
              >
                <PersonRow user={c.user} linkToProfile={false}>
                  <Ionicons
                    name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                    size={26}
                    color={checked ? colors.primary : colors.textSecondary}
                  />
                </PersonRow>
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <View
        style={[
          styles.bar,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 12 },
        ]}
      >
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        <Button
          label={t('chat.group.createCount', { count: chosen.length })}
          disabled={!title.trim() || chosen.length === 0}
          loading={create.isPending}
          onPress={submit}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 12, paddingBottom: 24 },
  bar: { gap: 8, paddingTop: 8 },
});
