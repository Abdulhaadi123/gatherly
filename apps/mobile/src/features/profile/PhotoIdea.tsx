import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';

export const PHOTO_SLOTS = 6;

interface PhotoIdeaProps {
  /** How many photos there are. Nothing is shown once every place is taken. */
  count: number;
  busy?: boolean;
  onAdd: () => void;
  /** With it, the card can be put away. */
  onClose?: () => void;
}

/** What the next photo could show, and how many there are still to go. */
export function PhotoIdea({ count, busy = false, onAdd, onClose }: PhotoIdeaProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  if (count >= PHOTO_SLOTS) return null;
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.primarySoft }]}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: colors.primary }]}>
          <Ionicons name="camera-outline" size={18} color={colors.textOnPrimary} />
        </View>
        <View style={styles.flex}>
          <AppText variant="caption" color="textSecondary">
            {t('photos.nextIdea')}
          </AppText>
          <AppText variant="bodyStrong">{t(`photos.ideas.${count}`)}</AppText>
        </View>
        {onClose ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={12}
            onPress={onClose}
          >
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.steps}>
        {Array.from({ length: PHOTO_SLOTS }, (_, i) => (
          <View
            key={i}
            style={[styles.step, { backgroundColor: i < count ? colors.primary : colors.surface }]}
          />
        ))}
        <AppText variant="caption" color="textSecondary">
          {t('photos.progress', { count, max: PHOTO_SLOTS })}
        </AppText>
      </View>
      <Button label={t('photos.add')} icon="add" loading={busy} onPress={onAdd} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  step: { flex: 1, height: 4, borderRadius: 2 },
});
