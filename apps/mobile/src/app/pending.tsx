import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { signOut } from '@/features/auth/queries';
import { useMe } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';

function Step({
  done,
  title,
  body,
  action,
}: {
  done: boolean;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.step}>
      <Ionicons
        name={done ? 'checkmark-circle' : 'ellipse-outline'}
        size={26}
        color={done ? colors.success : colors.textSecondary}
      />
      <View style={styles.stepText}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color="textSecondary">
          {body}
        </AppText>
        {action && !done ? (
          <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
            <Button label={action.label} variant="secondary" onPress={action.onPress} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The waiting room: shown while an admin reviews the profile. Checks for approval every 20 seconds. */
export default function PendingScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const me = useMe({ pollSeconds: 20 });

  const data = me.data;
  const status = data?.status;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={me.isRefetching}
          onRefresh={() => void me.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <View style={[styles.orb, { backgroundColor: colors.primarySoft }]}>
        <Ionicons
          name={
            status === 'SUSPENDED' || status === 'BANNED'
              ? 'lock-closed-outline'
              : 'hourglass-outline'
          }
          size={40}
          color={colors.primary}
        />
      </View>

      <AppText variant="title" align="center">
        {t('pending.title')}
      </AppText>
      <AppText variant="body" color="textSecondary" align="center">
        {t('pending.body')}
      </AppText>

      {data?.lastApprovalNote ? (
        <Notice message={t('pending.changesRequested', { note: data.lastApprovalNote })} />
      ) : null}
      {me.isError ? <Notice tone="error" message={t('errors.network')} /> : null}

      <Card style={{ gap: 18 }}>
        <Step
          done={data?.emailVerified ?? false}
          title={t('pending.stepEmail')}
          body={t('pending.stepEmailBody', { email: data?.email ?? '' })}
          action={{ label: t('pending.enterCode'), onPress: () => router.push('/verify-email') }}
        />
        <Step
          done={(data?.photos.length ?? 0) > 0}
          title={t('pending.stepPhoto')}
          body={t('pending.stepPhotoBody')}
          action={{ label: t('pending.addPhoto'), onPress: () => router.push('/profile/edit') }}
        />
        <Step
          done={(data?.completion.percent ?? 0) >= 60}
          title={t('pending.stepProfile', { percent: data?.completion.percent ?? 0 })}
          body={t('pending.stepProfileBody')}
          action={{
            label: t('pending.completeProfile'),
            onPress: () => router.push('/profile/edit'),
          }}
        />
      </Card>

      <Button
        label={t('pending.refresh')}
        onPress={() => void me.refetch()}
        loading={me.isRefetching}
      />
      <Button
        label={t('settings.logOut')}
        variant="secondary"
        onPress={() => void signOut(queryClient)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 16 },
  orb: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  step: { flexDirection: 'row', gap: 12 },
  stepText: { flex: 1, gap: 2 },
});
