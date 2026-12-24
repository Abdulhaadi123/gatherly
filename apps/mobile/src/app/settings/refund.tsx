import { type Href, router } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { useRefundable } from '@/features/events/queries';
import { rupees } from '@/lib/money';
import { useTheme } from '@/theme/theme';

/** Choose which paid ticket to ask money back for; the request itself is on the event's screen. */
export default function ChooseRefundScreen() {
  const { colors, layout } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const tickets = useRefundable();
  const items = tickets.data?.items ?? [];

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('refunds.title')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
      >
        {tickets.isPending ? (
          <ActivityIndicator color={colors.primary} />
        ) : tickets.isError ? (
          <Notice tone="error" message={t('errors.network')} />
        ) : items.length === 0 ? (
          <AppText color="textSecondary">{t('refunds.empty')}</AppText>
        ) : (
          <RowGroup>
            {items.map((item, index) => (
              <ListRow
                key={item.eventId}
                title={item.title}
                subtitle={new Date(item.startsAt).toLocaleDateString(i18n.language, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
                value={rupees(item.amountMinor)}
                last={index === items.length - 1}
                onPress={() => router.push(`/events/${item.eventId}/refund` as Href)}
              />
            ))}
          </RowGroup>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 12 },
});
