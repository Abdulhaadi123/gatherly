import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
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
import { CODE_LENGTH, cleanCode, showCode } from '@/features/friends/friend-code';
import { lookupFriendCode, useMyFriendCode, useRenewFriendCode } from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';

type Found = Awaited<ReturnType<typeof lookupFriendCode>>;

/** Share my 8-character code, or type a friend's code to find them. */
export default function AddFriendsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const mine = useMyFriendCode();
  const renew = useRenewFriendCode();
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const outlined = [styles.card, { borderColor: colors.primary, backgroundColor: 'transparent' }];

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  /** Gives the code its full three days, then hands it over. */
  const hand = (over: (code: string) => void) =>
    renew.mutate(undefined, { onSuccess: (fresh) => over(showCode(fresh.code)) });

  async function find() {
    setError(null);
    setFound(null);
    setBusy(true);
    try {
      setFound(await lookupFriendCode(cleanCode(code)));
    } catch (e) {
      setError(errorKey(e) === 'errors.generic' ? 'errors.code_not_found' : errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  const problem = renew.error ?? mine.error;
  const ready = cleanCode(code).length === CODE_LENGTH;

  return (
    <FormScreen title={t('friends.addTitle')}>
      <AppText color="textSecondary">{t('friends.addIntro')}</AppText>
      {problem ? <Notice tone="error" message={t(errorKey(problem))} /> : null}

      <Card style={outlined}>
        <AppText variant="heading">{t('friends.yourCode')}</AppText>
        <AppText
          variant="title"
          accessibilityLabel={mine.data?.code.split('').join(' ')}
          selectable
        >
          {mine.data ? showCode(mine.data.code) : '····-····'}
        </AppText>
        <AppText color="textSecondary">{t('friends.validity')}</AppText>
        <Button
          label={t('friends.share')}
          disabled={!mine.data || renew.isPending}
          onPress={() =>
            hand(
              (fresh) => void Share.share({ message: t('friends.shareMessage', { code: fresh }) }),
            )
          }
        />
        <Button
          label={copied ? t('friends.copied') : t('friends.copy')}
          variant="secondary"
          disabled={!mine.data || renew.isPending}
          onPress={() =>
            hand((fresh) => void Clipboard.setStringAsync(fresh).then(() => setCopied(true)))
          }
        />
      </Card>

      <Card style={outlined}>
        <AppText variant="heading">{t('friends.haveCode')}</AppText>
        <TextField
          label={t('friends.theirCode')}
          placeholder="ABCD-EFGH"
          hideLabel
          hint={t('friends.codeHint')}
          error={error}
          value={code}
          onChangeText={(typed) => {
            setError(null);
            setCode(showCode(typed));
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => ready && void find()}
        />
        <Button
          label={t('friends.find')}
          onPress={() => void find()}
          loading={busy}
          disabled={!ready}
        />
        {found ? (
          <View style={styles.found}>
            <PersonRow user={found.user} />
            <RelationshipAction userId={found.user.id} relationship={found.relationship} />
          </View>
        ) : null}
        <AppText color="textSecondary">{t('friends.limitsNote')}</AppText>
      </Card>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 20 },
  found: { gap: 12 },
});
