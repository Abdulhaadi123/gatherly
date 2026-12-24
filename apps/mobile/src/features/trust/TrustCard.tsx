import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { PublicProfile } from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';
import { RateSheet } from './RateSheet';

/** Somebody's trust score, with the button that lets me add mine. */
export function TrustCard({ userId, trust }: { userId: string; trust: PublicProfile['trust'] }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [rating, setRating] = useState(false);
  const scored = trust.count > 0;

  return (
    <Card elevated style={styles.card}>
      <View style={styles.row}>
        <Ionicons name="star" size={24} color={colors.warning} />
        <View style={styles.flex}>
          <AppText variant="title">
            {scored ? t('trust.outOf', { average: trust.average.toFixed(1) }) : t('trust.new')}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {scored ? t('users.ratedBy', { count: trust.count }) : t('trust.noScores')}
          </AppText>
        </View>
      </View>
      {trust.canRate ? (
        <View style={styles.button}>
          <Button
            compact
            variant="secondary"
            icon="star-outline"
            label={t(trust.mine ? 'trust.changeRating' : 'trust.rate')}
            onPress={() => setRating(true)}
          />
        </View>
      ) : null}
      {rating ? (
        <RateSheet userId={userId} mine={trust.mine} onClose={() => setRating(false)} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flex: { flex: 1 },
  button: { alignSelf: 'flex-start' },
});
