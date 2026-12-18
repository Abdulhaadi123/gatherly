import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import { useDecideRequest, useJoinRequests } from '@/features/circles/queries';
import { PersonRow } from '@/features/friends/components';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

/** People waiting to join a circle that asks for approval. Only the people who run it can open this. */
export default function RequestsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useJoinRequests(id);
  const decide = useDecideRequest(id);
  const items = flattenPages(list.data);
  const busy = decide.isPending ? decide.variables?.userId : undefined;
  const answer = (userId: string, decision: 'accept' | 'decline') =>
    decide.mutate({ userId, decision }, { onError: (e) => Alert.alert(t(errorKey(e))) });

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('circles.requestsTitle')} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.user.id}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
        }}
        onEndReached={() =>
          list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => (
          <PersonRow user={item.user}>
            <View style={styles.actions}>
              <Button
                compact
                label={t('friends.accept')}
                loading={busy === item.user.id}
                onPress={() => answer(item.user.id, 'accept')}
              />
              <Button
                compact
                variant="secondary"
                label={t('friends.decline')}
                disabled={busy === item.user.id}
                onPress={() => answer(item.user.id, 'decline')}
              />
            </View>
          </PersonRow>
        )}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 48 }}>
              {t('circles.noRequests')}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  actions: { flexDirection: 'row', gap: 8 },
});
