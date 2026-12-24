import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import { useLikers } from '@/features/posts/queries';
import { useTheme } from '@/theme/theme';

/** Who liked a post. */
export default function LikesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useLikers(id);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('posts.likesTitle')} />
      <PagedList
        query={list}
        gap={0}
        keyOf={(person) => person.id}
        render={(person) => <PersonRow user={person} />}
        emptyText={t('posts.noLikes')}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
