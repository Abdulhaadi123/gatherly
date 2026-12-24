import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { sitePage } from '@/lib/site';
import { useTheme } from '@/theme/theme';
import type { MeetStatus } from './queries';
import { MANAGE_URL } from './store';

/** A paid page's frame: a close cross at the top and everything else scrolling under it. */
export function CloseScreen({ children }: { children: ReactNode }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const size = layout.minTouchTarget;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/meet'))}
        style={[
          styles.close,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: colors.surfaceMuted,
          },
        ]}
      >
        <Ionicons name="close" size={24} color={colors.text} />
      </Pressable>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
      >
        {children}
      </ScrollView>
    </View>
  );
}

interface PlanHeroProps {
  /** "Plus" or "Premium", written after "Meet" in the plan's colour. */
  name: string;
  subtitle: string;
  premium?: boolean;
}

export function PlanHero({ name, subtitle, premium }: PlanHeroProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.hero}>
      {/* Back to the two side by side, whichever way this page was reached. */}
      <Pressable
        accessibilityRole="link"
        onPress={() => router.dismissTo('/meet/plans')}
        hitSlop={8}
      >
        <AppText variant="bodyStrong">{t('meet.plans.compare')}</AppText>
      </Pressable>
      <View
        style={[
          styles.mark,
          {
            borderRadius: radius.md,
            backgroundColor: premium ? colors.premiumSoft : colors.primarySoft,
          },
        ]}
      >
        <Ionicons name="people" size={36} color={premium ? colors.premium : colors.primary} />
      </View>
      <AppText variant="display" align="center" accessibilityRole="header">
        {`${t('meet.title')} `}
        <AppText variant="display" color={premium ? 'premium' : 'primary'}>
          {name}
        </AppText>
      </AppText>
      <AppText color="textSecondary" align="center">
        {subtitle}
      </AppText>
    </View>
  );
}

/** What someone already pays for, with the way to change it in the store. */
export function ActivePlan({ plus }: { plus: NonNullable<MeetStatus['plus']> }) {
  const { t, i18n } = useTranslation();
  const date = new Date(plus.expiresAt).toLocaleDateString(i18n.language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return (
    <View style={styles.gap}>
      <AppText variant="heading" align="center">
        {t('meet.plus.active', { plan: t(`meet.plus.${plus.plan}`) })}
      </AppText>
      <AppText color="textSecondary" align="center">
        {t('meet.plus.until', { date })}
      </AppText>
      <Button
        variant="secondary"
        label={t('meet.plus.manage')}
        onPress={() => void Linking.openURL(MANAGE_URL)}
      />
    </View>
  );
}

/** The small print every paid page ends with. */
export function PlanFooter() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const links = [
    // Restoring asks the store, which is not connected yet.
    [t('meet.plus.restore'), () => Alert.alert(t('meet.plus.restore'), t('meet.plus.soon'))],
    [t('meet.plus.terms'), sitePage('terms') ?? null],
    [t('meet.plus.privacy'), sitePage('privacy') ?? null],
  ] as const;

  return (
    <View style={[styles.footer, { borderTopColor: colors.border }]}>
      <AppText variant="caption" color="textSecondary" style={styles.fine}>
        {t('meet.plus.conduct')}
      </AppText>
      <View style={styles.links}>
        {links.map(([label, onPress]) =>
          onPress ? (
            <Pressable key={label} accessibilityRole="link" onPress={onPress} hitSlop={8}>
              <AppText variant="caption" color="textSecondary" style={styles.underline}>
                {label}
              </AppText>
            </Pressable>
          ) : null,
        )}
      </View>
    </View>
  );
}

/** "Renews by itself through your store account." */
export const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

const styles = StyleSheet.create({
  fine: { fontSize: 11.5, lineHeight: 17 },
  root: { flex: 1 },
  close: { alignSelf: 'flex-end', alignItems: 'center', justifyContent: 'center', margin: 12 },
  content: { gap: 16 },
  hero: { alignItems: 'center', gap: 10 },
  mark: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  gap: { gap: 10 },
  footer: { borderTopWidth: 1, paddingTop: 14, gap: 14 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  underline: { textDecorationLine: 'underline' },
});
