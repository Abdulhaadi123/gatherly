import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { SUPPORT_EMAIL, writeToSupport } from '@/lib/support';
import { useTheme } from '@/theme/theme';
import type { EventDraft } from '../logic';

/** What a host of a paid event agrees to; the ones about money stand out. */
const TERMS = [
  { key: 'described', strong: false },
  { key: 'fee', strong: true },
  { key: 'payout', strong: false },
  { key: 'hold', strong: false },
  { key: 'share', strong: true },
] as const;

interface HostAgreementProps {
  draft: EventDraft;
  patch: (changes: Partial<EventDraft>) => void;
}

/** The last tick before publishing, and how to have the event shown first. */
export function HostAgreement({ draft, patch }: HostAgreementProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const paid = draft.tickets.length > 0;
  const title = t(paid ? 'events.create.agreement' : 'events.create.conductTitle');

  return (
    <>
      <Checkbox
        top
        checked={draft.conductAccepted}
        onChange={(conductAccepted) => patch({ conductAccepted })}
        accessibilityLabel={title}
      >
        <AppText variant="bodyStrong">{title}</AppText>
        {paid ? (
          <View style={styles.terms}>
            {TERMS.map(({ key, strong }) => (
              <AppText
                key={key}
                variant={strong ? 'bodyStrong' : 'body'}
                color={strong ? 'text' : 'textSecondary'}
              >
                {t(`events.create.terms.${key}`)}
              </AppText>
            ))}
            <View
              style={[
                styles.warning,
                { backgroundColor: colors.warningSoft, borderRadius: radius.md },
              ]}
            >
              <Ionicons name="warning-outline" size={20} color={colors.warning} />
              <AppText variant="bodyStrong" color="warning" style={styles.flex}>
                {t('events.create.terms.outside')}
              </AppText>
            </View>
          </View>
        ) : (
          <AppText variant="caption" color="textSecondary">
            {t('events.create.conduct')}
          </AppText>
        )}
      </Checkbox>
      {SUPPORT_EMAIL ? (
        <Card style={styles.featured}>
          <Ionicons name="star-outline" size={22} color={colors.primary} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('events.create.featured')}</AppText>
            <AppText color="textSecondary">{t('events.create.featuredBody')}</AppText>
            <Pressable
              accessibilityRole="link"
              hitSlop={10}
              onPress={() => writeToSupport('Feature my event')}
            >
              <AppText variant="bodyStrong" color="primary">
                {t('events.create.featuredWrite')}
              </AppText>
            </Pressable>
          </View>
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  terms: { gap: 6, paddingTop: 2 },
  warning: { flexDirection: 'row', gap: 10, padding: 12, marginTop: 4 },
  featured: { flexDirection: 'row', gap: 12 },
});
