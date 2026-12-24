import { useQueryClient } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { useSettings, useUpdateSettings } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';
import { shareLocation } from './location';

/** Meet preferences: whether I share how far away I am. */
export function PreferencesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const settings = useSettings().data;
  const update = useUpdateSettings();
  const [denied, setDenied] = useState(false);

  async function shareDistance(value: boolean) {
    setDenied(false);
    try {
      await update.mutateAsync({ shareDistance: value });
      // The server takes a position only while sharing is on, so it is switched on first.
      if (value && !(await shareLocation(true))) {
        await update.mutateAsync({ shareDistance: false });
        setDenied(true);
      }
    } catch {
      // The switch has already rolled itself back, or the phone could not find a position yet.
    }
    void client.invalidateQueries({ queryKey: ['meet', 'deck'] });
  }

  return (
    <AppModal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            // Over the shade, so that it also shows around the round corners.
            marginTop: -radius.xl,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingBottom: insets.bottom + 16,
          },
        ]}
      >
        <View style={styles.row}>
          <AppText variant="title" accessibilityRole="header" style={styles.flex}>
            {t('meet.preferences')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            style={[styles.close, { width: layout.minTouchTarget, height: layout.minTouchTarget }]}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        {denied ? <Notice tone="error" message={t('meet.prefs.locationDenied')} /> : null}
        <View style={styles.row}>
          <AppText variant="bodyStrong" style={styles.flex}>
            {t('meet.prefs.shareDistance')}
          </AppText>
          <Switch
            accessibilityLabel={t('meet.prefs.shareDistance')}
            value={settings?.shareDistance ?? false}
            disabled={!settings}
            onValueChange={(value) => void shareDistance(value)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
        <AppText color="textSecondary">{t('meet.prefs.shareDistanceBody')}</AppText>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { paddingHorizontal: 20, paddingTop: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  close: { alignItems: 'center', justifyContent: 'center' },
});
