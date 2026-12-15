import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './ui/AppText';

type Section = 'home' | 'discover' | 'meet' | 'chat' | 'profile';

const ICON: Record<Section, keyof typeof Ionicons.glyphMap> = {
  home: 'home-outline',
  discover: 'compass-outline',
  meet: 'people-outline',
  chat: 'chatbubble-ellipses-outline',
  profile: 'person-circle-outline',
};

/** Empty state shown by the five tab screens until their phase is built. */
export function ComingSoon({ section, phase }: { section: Section; phase: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <View style={[styles.orb, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={ICON[section]} size={44} color={colors.primary} />
      </View>
      <AppText variant="title" align="center">
        {t(`comingSoon.${section}.title`)}
      </AppText>
      <AppText variant="body" color="textSecondary" align="center" style={styles.body}>
        {t(`comingSoon.${section}.body`)}
      </AppText>
      <AppText variant="label" color="textSecondary" align="center">
        {t('comingSoon.phaseLabel', { phase })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12, paddingTop: 56, paddingHorizontal: 16 },
  orb: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  body: { maxWidth: 320 },
});
