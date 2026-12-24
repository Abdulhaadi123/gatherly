import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useTheme } from '@/theme/theme';

/** A new circle went to the team: what happens now, and the two ways on. */
export function CircleSent({ name, onAnother }: { name: string; onAnother: () => void }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader bare title="" />
      <ScrollView
        contentContainerStyle={[styles.page, { paddingHorizontal: layout.screenPadding + 18 }]}
      >
        <View
          style={[
            styles.state,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primary,
              borderRadius: radius.pill,
            },
          ]}
        >
          <View style={[styles.tick, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="checkmark" size={20} color={colors.success} />
          </View>
          <AppText variant="bodyStrong" color="primary">
            {t('circles.inReview')}
          </AppText>
        </View>
        <View style={[styles.name, { borderColor: colors.border, borderRadius: radius.pill }]}>
          <AppText variant="bodyStrong">{name}</AppText>
        </View>
        <AppText variant="display" accessibilityRole="header">
          {t('circles.create.sentTitle')}
        </AppText>
        <AppText color="textSecondary">{t('circles.create.sentBody')}</AppText>
        <Card style={styles.next}>
          <AppText variant="bodyStrong">{t('circles.create.nextTitle')}</AppText>
          <AppText color="textSecondary">{t('circles.create.nextBody')}</AppText>
        </Card>
        <Button
          label={t('circles.create.toCircles')}
          onPress={() => router.dismissTo('/discover?tab=circles' as Href)}
        />
        <Button variant="secondary" label={t('circles.create.another')} onPress={onAnother} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center', gap: 12, paddingBottom: 48 },
  state: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingVertical: 8,
    paddingStart: 12,
    paddingEnd: 14,
  },
  tick: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { alignSelf: 'flex-start', borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  next: { gap: 6 },
});
