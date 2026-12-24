import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Brand } from '@/components/Brand';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';

/** Our own evening sky: lights over a dark ground, the same in both themes. */
const SKY = [
  'radial-gradient(circle at 24% 46%, rgba(255, 158, 122, 0.75), rgba(255, 158, 122, 0) 46%)',
  'radial-gradient(circle at 88% 24%, rgba(122, 108, 240, 0.7), rgba(122, 108, 240, 0) 52%)',
  'radial-gradient(circle at 92% 62%, rgba(226, 92, 142, 0.5), rgba(226, 92, 142, 0) 44%)',
  'linear-gradient(to bottom, #2a2350 0%, #6b3f86 34%, #a04c74 54%, #4a3044 76%, #1b1720 100%)',
].join(', ');

/** What a signed-out person sees first: one promise, and the two ways in. */
export default function WelcomeScreen() {
  const { fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const headline = [styles.headline, { fontFamily: fontFamily.extrabold }];

  return (
    <View style={styles.root}>
      {/* This page stays under the sign-up steps, which are light and need dark icons. */}
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          <Brand color="textOnPrimary" size={36} />
          <AppText variant="title" color="textOnPrimary">
            {t('welcome.tagline')}
          </AppText>
        </View>

        <View style={styles.bottom}>
          <View accessible accessibilityRole="header">
            <AppText color="textOnPrimary" style={headline}>
              {t('welcome.titleFirst')}
            </AppText>
            <AppText color="textOnPrimary" style={[headline, styles.quieter]}>
              {t('welcome.titleSecond')}
            </AppText>
          </View>
          <AppText color="textOnPrimary" style={[styles.subtitle, styles.quieter]}>
            {t('welcome.subtitle')}
          </AppText>
          <Button
            label={t('welcome.getStarted')}
            forward
            onPress={() => router.push('/(auth)/sign-up')}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(auth)/sign-in')}
            style={styles.signIn}
          >
            <AppText variant="button" color="textOnPrimary">
              {t('welcome.haveAccount')}
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1b1720', experimental_backgroundImage: SKY },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: 32, paddingHorizontal: 28 },
  top: { gap: 12 },
  bottom: { gap: 14 },
  headline: { fontSize: 42, lineHeight: 49, letterSpacing: -0.8 },
  quieter: { opacity: 0.82 },
  subtitle: { fontSize: 18, lineHeight: 26, marginBottom: 14 },
  signIn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
