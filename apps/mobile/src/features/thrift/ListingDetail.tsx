import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { useAge } from '@/features/posts/parts';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { rupees } from '@/lib/money';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { reportListing, useContactSeller, useListing } from './queries';
import { RiskNote } from './RiskNote';

/** One item: the picture, the price, who sells it and a way to write to them. */
export function ListingDetail({ listingId }: { listingId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const age = useAge();
  const query = useListing(listingId);
  const contact = useContactSeller();
  const [reporting, setReporting] = useState(false);
  const listing = query.data;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('thrift.title')} />
      {!listing ? (
        <ListStatus query={query} emptyText="" />
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={() => void query.refetch()}
                tintColor={colors.primary}
              />
            }
          >
            <ZoomableImage uri={listing.photoUrl} aspectRatio={0.8} />
            <View style={styles.words}>
              <AppText variant="display">{rupees(listing.priceMinor)}</AppText>
              <AppText variant="heading">{listing.title}</AppText>
              <AppText variant="caption" color="textSecondary">
                {`${listing.city} · ${age(listing.createdAt)}`}
              </AppText>
              {listing.status === 'APPROVED' ? null : (
                <AppText variant="bodyStrong" color="textSecondary">
                  {t(`thrift.status.${listing.status}`)}
                </AppText>
              )}
              {listing.reviewNote ? (
                <AppText color="textSecondary">{listing.reviewNote}</AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={listing.seller.displayName}
              onPress={() => router.push(`/users/${listing.seller.id}` as Href)}
              style={styles.seller}
            >
              <Avatar uri={listing.seller.photoUrl} name={listing.seller.displayName} size={48} />
              <View style={styles.flex}>
                <AppText variant="caption" color="textSecondary">
                  {t('thrift.seller')}
                </AppText>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {listing.seller.displayName}
                </AppText>
              </View>
            </Pressable>
            <RiskNote />
            {listing.isMine ? null : (
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => setReporting(true)}
                style={styles.report}
              >
                <AppText variant="bodyStrong" color="danger">
                  {t('thrift.report')}
                </AppText>
              </Pressable>
            )}
          </ScrollView>
          <View
            style={[
              styles.footer,
              { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 12 },
            ]}
          >
            {listing.isMine ? (
              <Button
                variant="secondary"
                label={t('thrift.mine')}
                onPress={() => router.push('/thrift/mine' as Href)}
              />
            ) : listing.status === 'APPROVED' ? (
              <Button
                icon="chatbubble-outline"
                label={t('thrift.contact')}
                loading={contact.isPending}
                onPress={() =>
                  contact.mutate(listing.id, {
                    onSuccess: ({ conversationId }) =>
                      router.push(`/chats/${conversationId}` as Href),
                    onError: sayError,
                  })
                }
              />
            ) : null}
          </View>
          <ReportSheet
            visible={reporting}
            onClose={() => setReporting(false)}
            send={(reason) => reportListing(listing.id, reason)}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 18, paddingBottom: 24 },
  words: { gap: 4 },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  report: { alignSelf: 'flex-start' },
  footer: { paddingTop: 8 },
});
