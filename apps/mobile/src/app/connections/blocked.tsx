import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import { useBlocked, useUnblock } from '@/features/friends/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

export default function BlockedScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const blocked = useBlocked();
  const unblock = useUnblock();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('settings.blocked')} />
      <FlatList
        data={flattenPages(blocked.data)}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
        }}
        onEndReached={() =>
          blocked.hasNextPage && !blocked.isFetchingNextPage && void blocked.fetchNextPage()
        }
        renderItem={({ item }) => (
          <PersonRow user={item.user} linkToProfile={false}>
            <Button
              label={t('blocked.unblock')}
              variant="secondary"
              onPress={() => unblock.mutate(item.id)}
            />
          </PersonRow>
        )}
        ListEmptyComponent={
          blocked.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 48 }}>
              {t('blocked.empty')}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
