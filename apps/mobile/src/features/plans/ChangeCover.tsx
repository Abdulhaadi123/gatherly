import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { pickPhoto } from '@/features/media/pick-photo';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { uploadPlanCover, useUpdatePlan } from './queries';

/** Over the picture of my own plan: puts another one in its place. */
export function ChangeCover({ planId }: { planId: string }) {
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const update = useUpdatePlan(planId);
  const [busy, setBusy] = useState(false);

  async function change() {
    try {
      const picture = await pickPhoto([4, 3]);
      if (!picture) return;
      setBusy(true);
      await update.mutateAsync({ coverKey: await uploadPlanCover(picture) });
    } catch (e) {
      sayError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={() => void change()}
      style={[
        styles.pill,
        shadow.card,
        {
          minHeight: layout.minTouchTarget,
          borderRadius: radius.pill,
          backgroundColor: colors.surface,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Ionicons name="image-outline" size={18} color={colors.text} />
      )}
      <AppText variant="bodyStrong">{t('plans.changeCover')}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
});
