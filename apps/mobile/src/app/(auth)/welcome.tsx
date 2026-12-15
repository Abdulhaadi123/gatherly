import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';

const POINTS = [
  { icon: 'people-outline', key: 'welcome.pointPeople' },
  { icon: 'calendar-outline', key: 'welcome.pointEvents' },
  { icon: 'chatbubbles-outline', key: 'welcome.pointCircles' },
] as const;

export default function WelcomeScreen() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 16,
        },
      ]}
    >
      <AppText variant="title" color="primary">
        {t('app.name')}
      </AppText>

      <View style={styles.hero}>
        <AppText variant="display" style={styles.headline}>
          {t('welcome.title')}
        </AppText>
        <AppText variant="body" color="textSecondary">
          {t('welcome.subtitle')}
        </AppText>

        <View style={styles.points}>
          {POINTS.map((p) => (
            <View key={p.key} style={styles.point}>
              <View
                style={[
                  styles.icon,
                  { backgroundColor: colors.primarySoft, borderRadius: radius.md },
                ]}
              >
                <Ionicons name={p.icon} size={22} color={colors.primary} />
              </View>
              <AppText variant="bodyStrong" style={styles.pointText}>
                {t(p.key)}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <Button label={t('welcome.getStarted')} onPress={() => router.push('/(auth)/sign-up')} />
        <Button
          label={t('welcome.haveAccount')}
          variant="secondary"
          onPress={() => router.push('/(auth)/sign-in')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, justifyContent: 'space-between' },
  hero: { gap: 12 },
  headline: { fontSize: 34, lineHeight: 40 },
  points: { gap: 14, marginTop: 20 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1 },
  actions: { gap: 12 },
});
