import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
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
  const [chosen, setChosen] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const people = flattenPages(friends.data);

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
    if (!title.trim()) return setProblem('chat.group.nameRequired');
    if (chosen.length === 0) return setProblem('chat.group.peopleRequired');
    create.mutate(
      { title: title.trim(), memberIds: chosen },
      {
        onSuccess: ({ conversationId }) => router.replace(`/chats/${conversationId}` as Href),
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('chat.newGroup')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={t('chat.groupName')}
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
        {people.length === 0 ? (
          <AppText color="textSecondary">{t('chat.noFriends')}</AppText>
        ) : (
          people.map((c) => (
            <Checkbox
              key={c.user.id}
              checked={chosen.includes(c.user.id)}
              onChange={() => toggle(c.user.id)}
              accessibilityLabel={c.user.displayName}
            >
              <View style={styles.person}>
                <Avatar uri={c.user.photoUrl} name={c.user.displayName} size={36} />
                <AppText variant="bodyStrong">{c.user.displayName}</AppText>
              </View>
            </Checkbox>
          ))
        )}
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        <Button label={t('chat.group.create')} loading={create.isPending} onPress={submit} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
