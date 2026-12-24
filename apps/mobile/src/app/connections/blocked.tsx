import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import { useBlocked, useUnblock } from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';

export default function BlockedScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const blocked = useBlocked();
  const unblock = useUnblock();
  const busy = unblock.isPending ? unblock.variables : undefined;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('settings.blocked')} />
      <PagedList
        query={blocked}
        gap={0}
        keyOf={(item) => item.id}
        render={(item) => (
          <PersonRow user={item.user} linkToProfile={false}>
            <Button
              label={t('blocked.unblock')}
              variant="secondary"
              loading={busy === item.id}
              onPress={() => unblock.mutate(item.id)}
            />
          </PersonRow>
        )}
        emptyText={t('blocked.empty')}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
