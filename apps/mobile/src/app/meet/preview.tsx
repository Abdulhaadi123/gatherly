import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { MeetProfile } from '@/features/meet/MeetProfile';
import { useMeetPreview } from '@/features/meet/queries';
import { useTheme } from '@/theme/theme';

/** My own card, exactly as other people get it. */
export default function MeetPreviewScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const preview = useMeetPreview();
  const [height, setHeight] = useState(0);

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 8,
        },
      ]}
    >
      <View style={[styles.top, { paddingHorizontal: layout.screenPadding }]}>
        <AppText variant="title" accessibilityRole="header" style={styles.flex}>
          {t('meet.preview.title')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/meet'))}
          style={[styles.done, { minHeight: layout.minTouchTarget }]}
        >
          <AppText variant="bodyStrong" color="primary">
            {t('common.done')}
          </AppText>
        </Pressable>
      </View>
      <AppText
        variant="caption"
        color="textSecondary"
        style={{ paddingHorizontal: layout.screenPadding }}
      >
        {t('meet.preview.note')}
      </AppText>
      <View style={styles.body} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {preview.isError ? <Notice tone="error" message={t(errorKey(preview.error))} /> : null}
        {preview.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {preview.data && height > 0 ? (
          <MeetProfile person={preview.data} height={height} peek={Math.round(height * 0.32)} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 8 },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  done: { justifyContent: 'center' },
  body: { flex: 1, marginHorizontal: 2 },
});
