import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

/** Next to the name of somebody who joined in the last two weeks. */
export function NewHereTag() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <AppText
      variant="caption"
      color="primary"
      style={[styles.tag, { backgroundColor: colors.primarySoft, borderRadius: radius.pill }]}
    >
      {t('posts.newHere')}
    </AppText>
  );
}

const styles = StyleSheet.create({
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    fontSize: 11,
    lineHeight: 16,
    overflow: 'hidden',
  },
});
