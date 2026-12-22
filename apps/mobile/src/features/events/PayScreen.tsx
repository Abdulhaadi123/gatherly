import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import type { PickedFile } from '@/features/profile/upload';
import { useTheme } from '@/theme/theme';
import { rupees } from './logic';
import { useEvent, usePaymentInstructions, useSendReceipt } from './queries';

/** Where to send the money, then the transaction number and a picture of the receipt. */
export function PayScreen({ eventId }: { eventId: string }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const event = useEvent(eventId).data;
  const instructions = usePaymentInstructions();
  const send = useSendReceipt(eventId);
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState<(PickedFile & { sizeBytes: number }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const price = event?.myRegistration?.priceMinor ?? 0;

  async function choose() {
    try {
      // Whole, never cropped: the transaction number can sit anywhere on a receipt.
      const file = await pickPhoto(null);
      if (file) setProof(file);
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  function submit() {
    if (reference.trim().length < 4) return setProblem('events.payment.referenceRequired');
    if (!proof) return setProblem('events.payment.proofRequired');
    setProblem(null);
    send.mutate(
      { reference, proof },
      {
        onSuccess: () => {
          Alert.alert(t('events.payment.sentTitle'), t('events.payment.sentBody'));
          router.back();
        },
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('events.payment.title')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <AppText variant="display">{rupees(price)}</AppText>
        <AppText color="textSecondary">{event?.title}</AppText>
        <Card style={styles.card}>
          <AppText variant="bodyStrong">{t('events.payment.sendTo')}</AppText>
          {instructions.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <AppText selectable>
              {instructions.data?.instructions || t('events.payment.notSetUp')}
            </AppText>
          )}
        </Card>
        <TextField
          label={t('events.payment.reference')}
          value={reference}
          onChangeText={setReference}
          autoCapitalize="characters"
          maxLength={60}
          hint={t('events.payment.referenceHint')}
        />
        {proof ? (
          <Image
            source={{ uri: proof.uri }}
            style={[styles.proof, { borderRadius: radius.md }]}
            contentFit="contain"
          />
        ) : null}
        <Button
          variant="secondary"
          icon="image-outline"
          label={t(proof ? 'events.payment.changeProof' : 'events.payment.addProof')}
          onPress={() => void choose()}
        />
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        <Button
          label={t('events.payment.send')}
          loading={send.isPending}
          // Nobody is asked to say they paid before there is anywhere to pay to.
          disabled={!instructions.data?.instructions}
          onPress={submit}
        />
        <AppText variant="caption" color="textSecondary">
          {t('events.payment.checkNote')}
        </AppText>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14 },
  card: { gap: 8 },
  proof: { width: '100%', height: 260 },
});
