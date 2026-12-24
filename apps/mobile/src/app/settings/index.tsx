import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Alert, I18nManager, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ListRow, RowGroup, SectionLabel, SwitchRow } from '@/components/ui/rows';
import { deactivateAccount, signOut } from '@/features/auth/queries';
import { ReferralCard } from '@/features/growth/ReferralCard';
import { MANAGE_URL, PREMIUM } from '@/features/meet/store';
import {
  type Settings,
  useMe,
  useSettings,
  useUpdateMe,
  useUpdateSettings,
} from '@/features/profile/queries';
import { switchLanguage } from '@/features/settings/language';
import { CompletionCard } from '@/features/profile/CompletionCard';
import { PhotoIdea } from '@/features/profile/PhotoIdea';
import {
  EMAIL_SWITCHES,
  NOTIFICATION_SWITCHES,
  PRIVACY_SWITCHES,
  SWITCH_ICONS,
  type BoolKey,
} from '@/features/settings/switches';
import { prefs, usePrefs } from '@/lib/prefs';
import { sayError } from '@/lib/say';
import { sitePage } from '@/lib/site';
import { SUPPORT_EMAIL, writeToSupport } from '@/lib/support';
import { useTheme } from '@/theme/theme';

/** A group of on/off rows driven by a list of setting keys. */
function SwitchGroup({
  keys,
  group,
  settings,
  onChange,
  plain,
}: {
  plain?: boolean;
  keys: BoolKey[];
  group: string;
  settings: Settings | undefined;
  onChange: (key: BoolKey, value: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <RowGroup plain={plain} borderless>
      {keys.map((key, i) => (
        <SwitchRow
          key={key}
          icon={SWITCH_ICONS[key]}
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

/** Shown once the website is online; the stores ask for them inside the app too. */
const DOCUMENTS = [
  { title: 'settings.guidelines', icon: 'people-outline', open: sitePage('guidelines') },
  { title: 'settings.terms', icon: 'document-text-outline', open: sitePage('terms') },
  { title: 'settings.privacyPolicy', icon: 'lock-closed-outline', open: sitePage('privacy') },
] as const;

export default function SettingsScreen() {
  const { colors, layout, radius, scheme } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const settings = useSettings();
  const update = useUpdateSettings();
  const updateMe = useUpdateMe();
  const { language } = usePrefs();
  const [pickLanguage, setPickLanguage] = useState(false);
  const [ideaClosed, setIdeaClosed] = useState(false);

  const s = settings.data;
  const main = me.data?.photos.find((p) => p.isMain) ?? me.data?.photos[0];
  const forward = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  const languages = [
    { id: 'phone', label: t('settings.phoneLanguage') },
    { id: 'en', label: 'English' },
    { id: 'ar', label: 'العربية' },
  ] as const;
  const chosen = language ?? 'phone';

  const onSwitch = (key: BoolKey, value: boolean) =>
    update.mutate({ [key]: value } as Partial<Settings>);

  async function chooseLanguage(next: (typeof languages)[number]['id']) {
    const { language: read, restartNeeded } = await switchLanguage(next === 'phone' ? null : next);
    // Emails and notifications are written in it too.
    updateMe.mutate({ language: read });
    if (restartNeeded) Alert.alert(t('settings.restartTitle'), t('settings.restartBody'));
  }

  function toggleDark(value: boolean) {
    const darkMode = value ? 'dark' : 'light';
    void prefs.set({ darkMode });
    update.mutate({ darkMode });
  }

  function confirmDeactivate() {
    Alert.alert(t('settings.deactivateTitle'), t('settings.deactivateBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deactivate'),
        style: 'destructive',
        onPress: () => void deactivateAccount().catch((e: unknown) => sayError(e)),
      },
    ]);
  }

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
        <Card style={styles.identity}>
          <Avatar uri={main?.url} name={me.data?.displayName ?? '?'} size={52} />
          <View style={styles.flex}>
            <AppText variant="heading" numberOfLines={1}>
              {me.data?.displayName ?? ''}
            </AppText>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {me.data?.email ?? ''}
            </AppText>
          </View>
          <Button
            compact
            label={t('settings.edit')}
            variant="secondary"
            onPress={() => router.push('/profile/edit')}
          />
        </Card>

        {me.data && !me.data.isPhotoVerified ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/verify')}
            style={[
              styles.verify,
              { backgroundColor: colors.successSoft, borderRadius: radius.lg },
            ]}
          >
            <Ionicons name="shield-checkmark-outline" size={24} color={colors.success} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{t('profile.verifyTitle')}</AppText>
              <AppText variant="caption" color="textSecondary">
                {t('settings.verifyHint')}
              </AppText>
            </View>
            <Ionicons name={forward} size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}

        <SectionLabel>{t('settings.account')}</SectionLabel>
        <RowGroup borderless>
          <ListRow
            icon="mail-outline"
            title={t('settings.email')}
            value={me.data?.emailVerified ? undefined : t('settings.notVerified')}
            subtitle={me.data?.email}
            onPress={me.data?.emailVerified ? undefined : () => router.push('/verify-email')}
          />
          <ListRow
            icon="key-outline"
            title={t('settings.changePassword')}
            onPress={() => router.push('/settings/change-password')}
          />
          <ListRow
            icon="person-circle-outline"
            title={t('meet.prefs.preview')}
            onPress={() => router.push('/meet/preview')}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.appearance')}</SectionLabel>
        <RowGroup borderless>
          <ListRow
            icon="language-outline"
            title={t('settings.language')}
            value={languages.find((one) => one.id === chosen)?.label}
            onPress={() => setPickLanguage(true)}
          />
          <SwitchRow
            icon="moon-outline"
            title={t('settings.darkMode')}
            // What the screen shows now, also when it is only following the phone.
            value={scheme === 'dark'}
            onValueChange={toggleDark}
            disabled={!s}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.notifications')}</SectionLabel>
        <SwitchGroup keys={NOTIFICATION_SWITCHES} group="push" settings={s} onChange={onSwitch} />

        <AppText variant="heading" style={styles.heading}>
          {t('settings.emailSection')}
        </AppText>
        <AppText variant="caption" color="textSecondary" style={styles.note}>
          {t('settings.emailNote')}
        </AppText>
        <SwitchGroup keys={EMAIL_SWITCHES} group="mail" settings={s} onChange={onSwitch} />
        <AppText variant="caption" color="textSecondary" style={styles.note}>
          {t('settings.safetyNotices')}
        </AppText>

        <SectionLabel>{t('settings.activityContent')}</SectionLabel>
        <RowGroup borderless tinted>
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
            icon="sparkles-outline"
            title={t('compliments.title')}
            onPress={() => router.push('/compliments' as Href)}
          />
          <ListRow
            icon="bookmark-outline"
            title={t('saved.title')}
            onPress={() => router.push('/saved' as Href)}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.connections')}</SectionLabel>
        <RowGroup borderless tinted>
          <ListRow
            icon="people-outline"
            title={t('settings.yourConnections')}
            onPress={() => router.push('/connections')}
          />
          <ListRow
            icon="git-pull-request-outline"
            title={t('settings.requests')}
            onPress={() => router.push('/connections/requests')}
          />
          <ListRow
            icon="ban-outline"
            title={t('settings.blocked')}
            onPress={() => router.push('/connections/blocked')}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.payments')}</SectionLabel>
        <RowGroup borderless tinted>
          <ListRow
            icon="sparkles-outline"
            title={t('settings.meetPlans')}
            subtitle={t('settings.meetPlansHint')}
            onPress={() => router.push('/meet/plans')}
          />
          <ListRow
            icon="flash-outline"
            title={t('meet.boost.title')}
            subtitle={t('settings.boostHint', { hours: PREMIUM.boostHours })}
            onPress={() => router.push('/meet/boost')}
          />
          <ListRow
            icon="card-outline"
            title={t('meet.plus.manage')}
            right={<Ionicons name="open-outline" size={18} color={colors.textSecondary} />}
            onPress={() => void Linking.openURL(MANAGE_URL)}
            last
          />
        </RowGroup>

        <SectionLabel>{t('settings.help')}</SectionLabel>
        <RowGroup borderless tinted>
          {SUPPORT_EMAIL ? (
            <>
              <ListRow
                icon="shield-outline"
                title={t('settings.childSafety')}
                onPress={() => writeToSupport('Child safety concern')}
              />
              <ListRow
                icon="bulb-outline"
                title={t('settings.suggest')}
                onPress={() => writeToSupport('Feature suggestion')}
              />
              <ListRow
                icon="shield-checkmark-outline"
                title={t('settings.contactModerator')}
                subtitle={t('settings.contactModeratorHint')}
                onPress={() => writeToSupport('For a moderator')}
              />
              <ListRow
                icon="mail-outline"
                title={t('settings.contactSupport')}
                onPress={() => writeToSupport('Support')}
              />
            </>
          ) : null}
          <ListRow
            icon="megaphone-outline"
            title={t('support.title', { app: t('app.name') })}
            subtitle={t('support.hint')}
            onPress={() => router.push('/support' as Href)}
            last={!DOCUMENTS[0].open}
          />
          {DOCUMENTS.map(({ title, icon, open }, index) =>
            open ? (
              <ListRow
                key={title}
                icon={icon}
                title={t(title)}
                right={<Ionicons name="open-outline" size={18} color={colors.textSecondary} />}
                onPress={open}
                last={index === DOCUMENTS.length - 1}
              />
            ) : null,
          )}
        </RowGroup>

        <ReferralCard />

        <Pressable accessibilityRole="button" onPress={() => void signOut()} style={styles.logOut}>
          <Ionicons name="log-out-outline" size={20} color={colors.textSecondary} />
          <AppText variant="bodyStrong" color="textSecondary">
            {t('settings.logOut')}
          </AppText>
        </Pressable>

        <AppText variant="heading" style={styles.heading}>
          {t('settings.privacy')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings/refund' as Href)}
          style={[styles.outlined, { borderColor: colors.primary, borderRadius: radius.lg }]}
        >
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('refunds.title')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('refunds.hint')}
            </AppText>
          </View>
          <Ionicons name={forward} size={18} color={colors.primary} />
        </Pressable>
        <SwitchGroup
          plain
          keys={PRIVACY_SWITCHES}
          group="privacyItems"
          settings={s}
          onChange={onSwitch}
        />

        <AppText variant="heading" style={styles.heading}>
          {t('settings.accountEnd')}
        </AppText>
        <View style={styles.buttons}>
          <Button
            variant="secondary"
            icon="shield-checkmark-outline"
            label={t('settings.loginMethods')}
            onPress={() => router.push('/settings/login-methods')}
          />
          <Button
            variant="secondary"
            label={t('settings.deactivate')}
            accessibilityHint={t('settings.deactivateHint')}
            onPress={confirmDeactivate}
          />
          <Button
            variant="danger"
            label={t('settings.deleteAccount')}
            onPress={() => router.push('/settings/delete-account')}
          />
        </View>
        {me.data ? (
          <View style={styles.next}>
            <CompletionCard completion={me.data.completion} />
            {ideaClosed ? null : (
              <PhotoIdea
                count={me.data.photos.length}
                onAdd={() => router.push('/profile/edit')}
                onClose={() => setIdeaClosed(true)}
              />
            )}
          </View>
        ) : null}
      </ScrollView>

      <ChoiceSheet
        visible={pickLanguage}
        title={t('settings.language')}
        options={[...languages]}
        selected={[chosen]}
        onChange={(sel) => {
          const next = languages.find((one) => one.id === sel[0]);
          if (next) void chooseLanguage(next.id);
        }}
        onClose={() => setPickLanguage(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  verify: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginTop: 10 },
  heading: { marginTop: 28, marginBottom: 6 },
  note: { marginVertical: 8, marginHorizontal: 4 },
  outlined: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1 },
  logOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    marginTop: 6,
  },
  buttons: { gap: 10, marginBottom: 24 },
  next: { gap: 14 },
});
