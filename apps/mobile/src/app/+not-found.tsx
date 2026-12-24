import { router, Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';

/** A link to a screen that does not exist (an old link, a typo). */
export default function NotFoundScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <AppText variant="title" align="center">
        {t('notFound.title')}
      </AppText>
      <AppText color="textSecondary" align="center">
        {t('notFound.body')}
      </AppText>
      <Button label={t('notFound.home')} onPress={() => router.replace('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28 },
});
