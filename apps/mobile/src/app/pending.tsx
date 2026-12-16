import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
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

/**
 * The waiting room: the profile was sent for review and an admin has not decided yet. The screen
 * checks by itself every 20 seconds; "Check approval status" asks right now and says what it found.
 */
export default function PendingScreen() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const me = useMe({ pollSeconds: 20 });
  const [asked, setAsked] = useState(false);

  const data = me.data;
  const blocked = data?.status === 'SUSPENDED' || data?.status === 'BANNED';

  async function check() {
    setAsked(true);
    await me.refetch();
  }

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
      <Card style={styles.card}>
        <View
          style={[styles.tag, { backgroundColor: colors.primarySoft, borderRadius: radius.pill }]}
        >
          <AppText variant="label" color="primary">
            {t('pending.tag')}
          </AppText>
        </View>
        <View style={styles.icon}>
          <Ionicons
            name={blocked ? 'lock-closed-outline' : 'hourglass-outline'}
            size={40}
            color={colors.primary}
          />
        </View>
        <AppText variant="title" align="center" accessibilityRole="header">
          {t('pending.title')}
        </AppText>
        <AppText variant="body" color="textSecondary" align="center">
          {t('pending.body')}
        </AppText>

        {data?.lastApprovalNote ? (
          <>
            <Notice message={t('pending.changesRequested', { note: data.lastApprovalNote })} />
            <Button
              label={t('pending.editProfile')}
              variant="secondary"
              onPress={() => router.push('/profile/edit')}
            />
          </>
        ) : null}
        {me.isError ? <Notice tone="error" message={t('errors.network')} /> : null}

        {data && !data.emailVerified ? (
          <Button
            label={t('pending.confirmEmail')}
            variant="secondary"
            onPress={() => router.push('/verify-email')}
          />
        ) : null}

        <Button label={t('pending.check')} onPress={() => void check()} loading={me.isRefetching} />
        {asked && !me.isRefetching && !me.isError ? (
          <AppText
            variant="caption"
            color="textSecondary"
            align="center"
            accessibilityLiveRegion="polite"
          >
            {t('pending.notYet')}
          </AppText>
        ) : null}
      </Card>

      <Button
        label={t('settings.logOut')}
        variant="secondary"
        onPress={() => void signOut(queryClient)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, gap: 16 },
  card: { gap: 14, alignItems: 'stretch', paddingVertical: 28 },
  tag: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 6 },
  icon: { alignSelf: 'center' },
});
