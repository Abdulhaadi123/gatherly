import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import { useLikers } from '@/features/posts/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

/** Who liked a post. */
export default function LikesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useLikers(id);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('posts.likesTitle')} />
      <FlatList
        data={flattenPages(list.data)}
        keyExtractor={(person) => person.id}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
        }}
        onEndReached={() =>
          list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => <PersonRow user={item} />}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 48 }}>
              {t('posts.noLikes')}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
