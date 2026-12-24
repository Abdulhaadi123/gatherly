import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { showCode } from '@/features/friends/friend-code';
import { useTheme } from '@/theme/theme';
import { useReferral } from './queries';

/** "Invite one friend": opens in place, and hands over the code to bring them in with. */
export function ReferralCard() {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const referral = useReferral(open);
  const { data } = referral;
  const code = data && !data.used ? data.code : null;

  const words = () => {
    if (referral.isError) return t(errorKey(referral.error));
    if (data?.used) return t('referral.used');
    if (code) return t('referral.body', { app: t('app.name') });
    return data?.availableAt
      ? t('referral.from', {
          date: new Date(data.availableAt).toLocaleDateString(i18n.language, {
            day: 'numeric',
            month: 'long',
          }),
        })
      : t('referral.later');
  };

  return (
    <View style={[styles.card, { borderColor: colors.primary, borderRadius: radius.lg }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((on) => !on)}
        style={styles.head}
      >
        <AppText variant="bodyStrong" style={styles.flex}>
          {t('settings.inviteFriend')}
        </AppText>
        <Ionicons name={open ? 'remove' : 'add'} size={22} color={colors.text} />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          {referral.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <AppText color="textSecondary">{words()}</AppText>
          )}
          {code ? (
            <Button
              icon="share-outline"
              label={t('referral.share')}
              onPress={() =>
                void Share.share({
                  message: t('referral.message', {
                    app: t('app.name'),
                    code: showCode(code),
                  }),
                })
              }
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, marginTop: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  body: { gap: 14, paddingHorizontal: 16, paddingBottom: 16 },
  flex: { flex: 1 },
});
