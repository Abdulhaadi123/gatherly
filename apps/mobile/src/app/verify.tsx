import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { signOut } from '@/features/auth/queries';
import { useMe } from '@/features/profile/queries';
import { useFaceCheck } from '@/features/trust/queries';
import { mediaSource } from '@/lib/media';
import { SUPPORT_EMAIL, writeToSupport } from '@/lib/support';
import { useTheme } from '@/theme/theme';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

/**
 * "Verify my photo": my main photo, a face check with the front camera, and the account options a
 * person stuck here may need.
 */
export default function VerifyScreen() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const me = useMe().data;
  const check = useFaceCheck();
  const [more, setMore] = useState(false);
  const [showStatus, setShowStatus] = useState(false);

  const state = check.data?.status;
  const main = me?.photos.find((p) => p.isMain) ?? me?.photos[0];

  // It may have been decided since the profile was last read.
  useEffect(() => {
    if (state === 'approved') void queryClient.invalidateQueries({ queryKey: ['me'] });
  }, [state, queryClient]);

  const statusLine =
    state === 'rejected'
      ? check.data?.problem
        ? t(`faceCheck.problems.${check.data.problem}`)
        : t('faceCheck.rejected', { reason: check.data?.reason ?? '' })
      : t(`faceCheck.${state ?? 'none'}`);

  const link = (label: string, onPress: () => void, color: 'primary' | 'textSecondary') => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.link, { minHeight: layout.minTouchTarget }]}
    >
      <AppText color={color} align="center">
        {label}
      </AppText>
    </Pressable>
  );

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.page,
        {
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 16,
        },
      ]}
    >
      <View style={styles.header}>
        <AppText variant="heading" color="primary">
          {t('app.name')}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={leave}>
          <AppText color="textSecondary">{t('faceCheck.notNow')}</AppText>
        </Pressable>
      </View>
      <AppText variant="display" accessibilityRole="header">
        {t('faceCheck.title')}
      </AppText>
      <AppText color="textSecondary">{t('faceCheck.subtitle')}</AppText>

      <Card elevated style={styles.card}>
        {main ? (
          <Image
            source={mediaSource(main.url)}
            style={[styles.photo, { borderRadius: radius.lg }]}
            contentFit="cover"
            transition={200}
            accessibilityLabel={t('faceCheck.mainPhoto')}
          />
        ) : null}
        <View>
          <AppText variant="bodyStrong">
            {t(main ? 'faceCheck.mainPhoto' : 'faceCheck.noPhoto')}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {t('faceCheck.mainPhotoHint')}
          </AppText>
        </View>
      </Card>

      {state === 'checking' || state === 'pending' || state === 'approved' ? (
        <Notice tone="success" message={statusLine} />
      ) : (
        <>
          {state === 'rejected' ? <Notice tone="error" message={statusLine} /> : null}
          <Button
            label={t('faceCheck.start')}
            disabled={!main}
            onPress={() => router.push('/face-check' as Href)}
          />
          <AppText variant="caption" color="textSecondary" align="center">
            {t('faceCheck.privacy')}
          </AppText>
        </>
      )}

      {link(t('faceCheck.change'), () => router.push('/profile/edit'), 'primary')}
      {link(t(more ? 'faceCheck.fewer' : 'faceCheck.more'), () => setMore(!more), 'textSecondary')}

      {more ? (
        <View>
          {link(
            t('faceCheck.status'),
            () => {
              setShowStatus(true);
              void check.refetch();
            },
            'textSecondary',
          )}
          {showStatus ? (
            <Notice tone="success" message={check.isFetching ? '…' : statusLine} />
          ) : null}
          {SUPPORT_EMAIL
            ? link(
                t('faceCheck.support'),
                () => writeToSupport(t('faceCheck.supportSubject')),
                'primary',
              )
            : null}
          {link(
            t('faceCheck.logOut', { name: me?.displayName ?? '' }),
            () => void signOut(),
            'textSecondary',
          )}
          {link(
            t('faceCheck.delete'),
            () => router.push('/settings/delete-account'),
            'textSecondary',
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Wider margins than a list screen: this one is a single column of actions.
  page: { gap: 10, paddingHorizontal: 24 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  card: { gap: 16, borderWidth: 0 },
  photo: { alignSelf: 'center', width: '42%', aspectRatio: 0.8 },
  link: { justifyContent: 'center' },
});
