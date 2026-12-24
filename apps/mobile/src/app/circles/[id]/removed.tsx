import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useLetBack, useRemovedPeople } from '@/features/circles/queries';
import { PersonRow } from '@/features/friends/components';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';

/** People who were put out of a circle, for those who run it: they can be let back. */
export default function RemovedPeopleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const letBack = useLetBack(id);
  const busy = letBack.isPending ? letBack.variables : undefined;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('circles.manage.removed')} />
      <PagedList
        query={useRemovedPeople(id)}
        gap={0}
        keyOf={({ user }) => user.id}
        emptyText={t('circles.manage.nobodyRemoved')}
        render={({ user }) => (
          <PersonRow user={user}>
            <Button
              compact
              variant="secondary"
              label={t('circles.manage.letBack')}
              loading={busy === user.id}
              onPress={() => letBack.mutate(user.id, { onError: sayError })}
            />
          </PersonRow>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
