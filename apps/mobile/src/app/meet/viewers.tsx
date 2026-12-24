import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import { useViewers } from '@/features/meet/queries';
import { useTheme } from '@/theme/theme';

/** Who opened my profile: part of the paid plans. */
export default function ProfileViewersScreen() {
  const { colors, layout, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const viewers = useViewers();
  const first = viewers.data?.pages[0];

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('meet.viewers.title')} />
      {viewers.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : first?.locked ? (
        <ScrollView
          contentContainerStyle={[
            styles.locked,
            { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <Card elevated style={styles.card}>
            <View
              style={[
                styles.mark,
                { borderRadius: radius.md, backgroundColor: colors.primarySoft },
              ]}
            >
              <Ionicons name="lock-closed-outline" size={28} color={colors.primary} />
            </View>
            <View style={[styles.pill, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="caption" color="primary" style={{ fontFamily: fontFamily.bold }}>
                {t('meet.plus.title')}
              </AppText>
            </View>
            <AppText variant="title">{t('meet.viewers.heading')}</AppText>
            <AppText color="textSecondary">{t('meet.viewers.locked')}</AppText>
            <AppText color="textSecondary">{t('meet.viewers.direct')}</AppText>
            <Button label={t('meet.viewers.unlock')} onPress={() => router.push('/meet/plus')} />
          </Card>
          <AppText color="textSecondary">{t('meet.viewers.theySee')}</AppText>
        </ScrollView>
      ) : (
        <PagedList
          query={viewers}
          keyOf={(item) => item.user.id}
          render={(item) => <PersonRow user={item.user} />}
          emptyText={t('meet.viewers.none')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  locked: { gap: 14, paddingTop: 8 },
  card: { gap: 14, padding: 20 },
  mark: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
});
