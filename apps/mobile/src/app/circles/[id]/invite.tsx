import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import { useInvitable, useInviteToCircle } from '@/features/circles/queries';
import { PersonRow } from '@/features/friends/components';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

/** Invite my connections to a circle. Each person can be invited once. */
export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useInvitable(id);
  const invite = useInviteToCircle(id);
  const items = flattenPages(list.data);
  const sending = invite.isPending ? invite.variables?.[0] : undefined;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('circles.inviteConnections')} />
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
            {item.state === 'can_invite' ? (
              <Button
                compact
                label={t('circles.invite')}
                loading={sending === item.user.id}
                onPress={() =>
                  invite.mutate([item.user.id], {
                    onError: (e) => Alert.alert(t(errorKey(e))),
                  })
                }
              />
            ) : (
              <AppText variant="label" color="textSecondary">
                {t(item.state === 'member' ? 'circles.alreadyIn' : 'circles.invited')}
              </AppText>
            )}
          </PersonRow>
        )}
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 48 }}>
              {t('circles.noConnections')}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
