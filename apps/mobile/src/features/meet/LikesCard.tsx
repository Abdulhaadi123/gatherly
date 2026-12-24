import Ionicons from '@expo/vector-icons/Ionicons';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import { Smudges } from './Smudges';

interface LikesCardProps {
  /** Likes with no answer yet. */
  count: number;
  /** When the latest arrived, already in words. */
  when: string;
  onOpen: () => void;
}

/** The stand-out notification for likes that are still waiting. */
export function LikesCard({ count, when, onOpen }: LikesCardProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.primary, borderRadius: radius.lg },
      ]}
    >
      <View style={styles.top}>
        <View>
          <Smudges count={1} size={64} />
          <View style={[styles.heart, { backgroundColor: colors.primary }]}>
            <Ionicons name="heart" size={12} color={colors.textOnPrimary} />
          </View>
        </View>
        <View style={styles.flex}>
          <View style={styles.label}>
            <Ionicons name="sparkles" size={14} color={colors.primary} />
            <AppText variant="label" color="primary">
              {t('meet.likesCard.label')}
            </AppText>
          </View>
          <AppText variant="heading">{t('meet.likesCard.title', { count })}</AppText>
          <AppText variant="caption" color="textSecondary">
            {t('meet.likesCard.body')}
          </AppText>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={[styles.action, { backgroundColor: colors.primary, borderRadius: radius.md }]}
      >
        <Ionicons name="heart-circle" size={18} color={colors.textOnPrimary} />
        <AppText variant="bodyStrong" color="textOnPrimary" style={styles.flex}>
          {t('meet.likesCard.action')}
        </AppText>
        <Ionicons
          name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
          size={18}
          color={colors.textOnPrimary}
        />
      </Pressable>
      <AppText variant="caption" color="textSecondary" style={styles.when}>
        {when}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1.5, padding: 14, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heart: {
    position: 'absolute',
    end: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  when: { alignSelf: 'flex-end' },
});
