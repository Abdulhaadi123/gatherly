import { useQueryClient } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ListRow, RowGroup, SectionLabel, SwitchRow } from '@/components/ui/rows';
import { deactivateAccount, signOut } from '@/features/auth/queries';
import { useMyFriendCode } from '@/features/friends/queries';
import {
  type Settings,
  useMe,
  useSettings,
  useUpdateMe,
  useUpdateSettings,
} from '@/features/profile/queries';
import { switchLanguage } from '@/features/settings/language';
import {
  EMAIL_SWITCHES,
  NOTIFICATION_SWITCHES,
  PRIVACY_SWITCHES,
  type BoolKey,
} from '@/features/settings/switches';
import { prefs, usePrefs } from '@/lib/prefs';
import { useTheme } from '@/theme/theme';

const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;

/** A group of on/off rows driven by a list of setting keys. */
function SwitchGroup({
  keys,
  group,
  settings,
  onChange,
}: {
  keys: BoolKey[];
  group: string;
  settings: Settings | undefined;
  onChange: (key: BoolKey, value: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <RowGroup>
      {keys.map((key, i) => (
        <SwitchRow
          key={key}
          title={t(`settings.${group}.${key}.title`)}
          subtitle={t(`settings.${group}.${key}.body`)}
          value={settings?.[key] ?? false}
          disabled={!settings}
          last={i === keys.length - 1}
          onValueChange={(value) => onChange(key, value)}
        />
      ))}
    </RowGroup>
  );
}

export default function SettingsScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const me = useMe();
  const settings = useSettings();
  const update = useUpdateSettings();
  const updateMe = useUpdateMe();
  const friendCode = useMyFriendCode();
  const { language } = usePrefs();
  const [pickLanguage, setPickLanguage] = useState(false);

  const s = settings.data;
  const main = me.data?.photos.find((p) => p.isMain) ?? me.data?.photos[0];
  const languageName = (me.data?.language ?? language ?? 'en') === 'ar' ? 'العربية' : 'English';

  const onSwitch = (key: BoolKey, value: boolean) =>
    update.mutate({ [key]: value } as Partial<Settings>);

  async function chooseLanguage(next: 'en' | 'ar') {
    const { restartNeeded } = await switchLanguage(next);
    updateMe.mutate({ language: next });
    if (restartNeeded) Alert.alert(t('settings.restartTitle'), t('settings.restartBody'));
  }

  function toggleDark(value: boolean) {
    const darkMode = value ? 'dark' : 'system';
    void prefs.set({ darkMode });
    update.mutate({ darkMode });
  }

  function confirmDeactivate() {
    Alert.alert(t('settings.deactivateTitle'), t('settings.deactivateBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deactivate'),
        style: 'destructive',
        onPress: () => void deactivateAccount(queryClient),
      },
    ]);
  }

  const mail = (subject: string) =>
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('settings.title')} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.identity}>
          <Avatar uri={main?.url} name={me.data?.displayName ?? '?'} size={64} />
          <View style={styles.flex}>
            <AppText variant="title" numberOfLines={1}>
              {me.data?.displayName ?? ''}
            </AppText>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {me.data?.email ?? ''}
            </AppText>
          </View>
          <Button
            label={t('settings.edit')}
            variant="secondary"
            onPress={() => router.push('/profile/edit')}
          />
        </View>

        <SectionLabel>{t('settings.account')}</SectionLabel>
        <RowGroup>
          <ListRow
            title={t('settings.email')}
            value={me.data?.emailVerified ? undefined : t('settings.notVerified')}
            subtitle={me.data?.email}
            onPress={me.data?.emailVerified ? undefined : () => router.push('/verify-email')}
          />
          <ListRow
            title={t('settings.loginMethods')}
            onPress={() => router.push('/settings/login-methods')}
          />
          <ListRow
            title={t('settings.changePassword')}
            onPress={() => router.push('/settings/change-password')}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.appearance')}</SectionLabel>
        <RowGroup>
          <ListRow
            title={t('settings.language')}
            value={languageName}
            onPress={() => setPickLanguage(true)}
          />
          <SwitchRow
            title={t('settings.darkMode')}
            value={s?.darkMode === 'dark'}
            onValueChange={toggleDark}
            disabled={!s}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.notifications')}</SectionLabel>
        <SwitchGroup keys={NOTIFICATION_SWITCHES} group="push" settings={s} onChange={onSwitch} />

        <SectionLabel>{t('settings.emailSection')}</SectionLabel>
        <SwitchGroup keys={EMAIL_SWITCHES} group="mail" settings={s} onChange={onSwitch} />
        <AppText variant="caption" color="textSecondary" style={styles.note}>
          {t('settings.safetyNotices')}
        </AppText>

        <SectionLabel>{t('settings.activityContent')}</SectionLabel>
        <RowGroup>
          <ListRow
            icon="stats-chart-outline"
            title={t('activity.title')}
            subtitle={t('activity.subtitle')}
            onPress={() => router.push('/activity' as Href)}
          />
          <ListRow
            icon="albums-outline"
            title={t('myContent.title')}
            onPress={() => router.push('/my-content' as Href)}
          />
          <ListRow
            icon="bookmark-outline"
            title={t('saved.title')}
            onPress={() => router.push('/saved' as Href)}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.connections')}</SectionLabel>
        <RowGroup>
          <ListRow
            title={t('settings.yourConnections')}
            onPress={() => router.push('/connections')}
          />
          <ListRow
            title={t('settings.requests')}
            onPress={() => router.push('/connections/requests')}
          />
          <ListRow
            title={t('settings.blocked')}
            onPress={() => router.push('/connections/blocked')}
            last
          />
        </RowGroup>

        {SUPPORT_EMAIL ? (
          <>
            <SectionLabel>{t('settings.help')}</SectionLabel>
            <RowGroup>
              <ListRow
                title={t('settings.childSafety')}
                onPress={() => mail('Child safety concern')}
              />
              <ListRow title={t('settings.suggest')} onPress={() => mail('Feature suggestion')} />
              <ListRow title={t('settings.contactSupport')} onPress={() => mail('Support')} last />
            </RowGroup>
          </>
        ) : null}

        <SectionLabel>{t('settings.grow')}</SectionLabel>
        <RowGroup>
          <ListRow
            title={t('settings.inviteFriend')}
            onPress={() =>
              void Share.share({
                message: t('friends.shareMessage', { code: friendCode.data?.code ?? '' }),
              })
            }
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.privacy')}</SectionLabel>
        <SwitchGroup
          keys={PRIVACY_SWITCHES}
          group="privacyItems"
          settings={s}
          onChange={onSwitch}
        />

        <SectionLabel>{t('settings.accountEnd')}</SectionLabel>
        <RowGroup>
          <ListRow title={t('settings.logOut')} onPress={() => void signOut(queryClient)} />
          <ListRow
            title={t('settings.deactivate')}
            subtitle={t('settings.deactivateHint')}
            onPress={confirmDeactivate}
          />
          <ListRow
            title={t('settings.deleteAccount')}
            destructive
            onPress={() => router.push('/settings/delete-account')}
            last
          />
        </RowGroup>
      </ScrollView>

      <ChoiceSheet
        visible={pickLanguage}
        title={t('settings.language')}
        options={[
          { id: 'en', label: 'English' },
          { id: 'ar', label: 'العربية' },
        ]}
        selected={[me.data?.language ?? language ?? 'en']}
        onChange={(sel) => sel[0] && void chooseLanguage(sel[0] as 'en' | 'ar')}
        onClose={() => setPickLanguage(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  note: { marginTop: 8, marginHorizontal: 4 },
});
