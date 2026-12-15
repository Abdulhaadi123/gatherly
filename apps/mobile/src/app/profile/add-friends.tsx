import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { PersonRow, RelationshipAction } from '@/features/friends/components';
import { lookupFriendCode, useMyFriendCode } from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';

type Found = Awaited<ReturnType<typeof lookupFriendCode>>;

/** Share my 8-character code, or type a friend's code to find them. */
export default function AddFriendsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const mine = useMyFriendCode();
  const [now] = useState(() => Date.now()); // fixed for this screen visit: renders stay pure
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function copy() {
    if (!mine.data) return;
    await Clipboard.setStringAsync(mine.data.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function find() {
    const clean = code.trim().toUpperCase();
    setError(null);
    setFound(null);
    if (!/^[A-Z0-9]{8}$/.test(clean)) return setError('validation.friendCode');
    setBusy(true);
    try {
      setFound(await lookupFriendCode(clean));
    } catch (e) {
      setError(errorKey(e) === 'errors.generic' ? 'errors.code_not_found' : errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  const expires = mine.data
    ? Math.max(1, Math.ceil((new Date(mine.data.expiresAt).getTime() - now) / 86_400_000))
    : 0;

  return (
    <FormScreen title={t('friends.addTitle')}>
      <Card style={styles.codeCard}>
        <AppText variant="label" color="textSecondary">
          {t('friends.yourCode')}
        </AppText>
        <AppText
          variant="display"
          color="primary"
          style={styles.code}
          accessibilityLabel={mine.data?.code.split('').join(' ')}
        >
          {mine.data?.code ?? '········'}
        </AppText>
        <AppText variant="caption" color="textSecondary">
          {mine.data ? t('friends.validDays', { count: expires }) : ''}
        </AppText>
        <View style={styles.codeActions}>
          <View style={styles.flex}>
            <Button
              label={copied ? t('friends.copied') : t('friends.copy')}
              variant="secondary"
              onPress={copy}
              disabled={!mine.data}
            />
          </View>
          <View style={styles.flex}>
            <Button
              label={t('friends.share')}
              onPress={() =>
                void Share.share({
                  message: t('friends.shareMessage', { code: mine.data?.code ?? '' }),
                })
              }
              disabled={!mine.data}
            />
          </View>
        </View>
      </Card>

      <View style={styles.divider}>
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <AppText variant="heading">{t('friends.findTitle')}</AppText>
      </View>

      {error ? <Notice tone="error" message={t(error)} /> : null}
      <TextField
        label={t('friends.theirCode')}
        value={code}
        onChangeText={(v) => setCode(v.toUpperCase())}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={8}
        returnKeyType="search"
        onSubmitEditing={find}
      />
      <Button label={t('friends.find')} onPress={find} loading={busy} />

      {found ? (
        <Card>
          <PersonRow user={found.user} />
          <View style={{ marginTop: 12 }}>
            <RelationshipAction userId={found.user.id} relationship={found.relationship} />
          </View>
        </Card>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  codeCard: { alignItems: 'center', gap: 8 },
  code: { letterSpacing: 6 },
  codeActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  flex: { flex: 1 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
});
