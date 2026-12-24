import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import {
  type ConnectionItem,
  useFriends,
  useIncomingRequests,
  useRemoveConnection,
  useRespond,
  useSentRequests,
} from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';

type Tab = 'friends' | 'requests' | 'sent';

/** Friends, requests waiting for me, and requests I sent. */
export default function ConnectionsScreen({ initialTab = 'friends' }: { initialTab?: Tab }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(initialTab);

  const friends = useFriends();
  const incoming = useIncomingRequests();
  const sent = useSentRequests();
  const respond = useRespond();
  const remove = useRemoveConnection();
  const answering = respond.isPending ? respond.variables?.id : undefined;
  const removing = remove.isPending ? remove.variables : undefined;

  const query = tab === 'friends' ? friends : tab === 'requests' ? incoming : sent;

  const actions = (item: ConnectionItem) => {
    if (tab === 'requests') {
      return (
        <View style={styles.actions}>
          <Button
            label={t('friends.accept')}
            loading={answering === item.id}
            onPress={() => respond.mutate({ id: item.id, action: 'accept' })}
          />
          <Button
            label={t('friends.decline')}
            variant="secondary"
            disabled={answering === item.id}
            onPress={() => respond.mutate({ id: item.id, action: 'decline' })}
          />
        </View>
      );
    }
    const label = tab === 'sent' ? t('friends.cancel') : t('friends.remove');
    return (
      <Button
        label={label}
        variant="secondary"
        loading={removing === item.id}
        onPress={() => remove.mutate(item.id)}
      />
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('connections.title')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {(['friends', 'requests', 'sent'] as const).map((key) => (
          <Chip
            key={key}
            label={t(`connections.tabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      <PagedList
        key={tab}
        query={query}
        gap={0}
        keyOf={(item) => item.id}
        render={(item) => <PersonRow user={item.user}>{actions(item)}</PersonRow>}
        emptyText={t(`connections.empty.${tab}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 8 },
});
