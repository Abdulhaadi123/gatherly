import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';

// Real store links are filled in when the apps are published.
const STORE_URL = Platform.select({
  ios: 'https://apps.apple.com/',
  default: 'https://play.google.com/store',
});

/** Blocks the whole app when the server says this build is too old. */
export function UpdateRequired() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Ionicons name="cloud-download-outline" size={64} color={colors.primary} />
      <AppText variant="title" align="center">
        {t('update.title')}
      </AppText>
      <AppText variant="body" color="textSecondary" align="center">
        {t('update.body')}
      </AppText>
      <Button label={t('update.button')} onPress={() => void Linking.openURL(STORE_URL)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
});
