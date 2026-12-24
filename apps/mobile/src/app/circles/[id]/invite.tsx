import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useInvitable, useInviteToCircle } from '@/features/circles/queries';
import { PersonRow } from '@/features/friends/components';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';

/** Invite my connections to a circle. Each person can be invited once. */
export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useInvitable(id);
  const invite = useInviteToCircle(id);
  const sending = invite.isPending ? invite.variables?.[0] : undefined;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('circles.inviteConnections')} />
      <PagedList
        query={list}
        gap={0}
        keyOf={(item) => item.user.id}
        render={(item) => (
          <PersonRow user={item.user}>
            {item.state === 'can_invite' ? (
              <Button
                compact
                label={t('circles.invite')}
                loading={sending === item.user.id}
                onPress={() => invite.mutate([item.user.id], { onError: sayError })}
              />
            ) : (
              <AppText variant="label" color="textSecondary">
                {t(item.state === 'member' ? 'circles.alreadyIn' : 'circles.invited')}
              </AppText>
            )}
          </PersonRow>
        )}
        emptyText={t('circles.noConnections')}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
