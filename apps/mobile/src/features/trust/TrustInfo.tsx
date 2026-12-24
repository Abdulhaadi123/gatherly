import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';

/** The small card that explains what the score under a name means. */
export function TrustInfo({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <AppModal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityLabel={t('common.close')}
        />
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl }]}>
          <Ionicons name="star" size={34} color={colors.warning} />
          <AppText variant="title" accessibilityRole="header">
            {t('trust.infoTitle')}
          </AppText>
          <AppText color="textSecondary">{t('trust.infoBody')}</AppText>
          <Button label={t('trust.gotIt')} onPress={onClose} />
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 20, gap: 12 },
});
