import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { mediaSource } from '@/lib/media';
import { rupees } from '@/lib/money';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { openListing } from './ListingTile';
import { type MyListing, useMarkSold, useMyListings, useRemoveListing } from './queries';

/** Everything I put up, whatever became of it. */
export function MyListings() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useMyListings();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('thrift.mine')}
        right={
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => router.push('/thrift/sell' as Href)}
          >
            <AppText variant="bodyStrong" color="primary">
              {t('thrift.sellShort')}
            </AppText>
          </Pressable>
        }
      />
      <PagedList
        query={list}
        keyOf={(item) => item.id}
        render={(item) => <Row listing={item} />}
        emptyText={t('thrift.mineEmpty')}
      />
    </View>
  );
}

function Row({ listing }: { listing: MyListing }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const sold = useMarkSold();
  const remove = useRemoveListing();
  const [asking, setAsking] = useState<'sold' | 'remove' | null>(null);
  const live = listing.status === 'APPROVED';

  function confirm() {
    const action = asking === 'sold' ? sold : remove;
    setAsking(null);
    action.mutate(listing.id, { onError: sayError });
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listing.title}
        onPress={() => openListing(listing.id)}
        style={styles.line}
      >
        <Image
          source={mediaSource(listing.photoUrl)}
          style={[styles.photo, { borderRadius: radius.md, backgroundColor: colors.surfaceMuted }]}
          contentFit="cover"
          transition={150}
        />
        <View style={styles.words}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {listing.title}
          </AppText>
          <AppText>{rupees(listing.priceMinor)}</AppText>
          <AppText
            variant="caption"
            color={live ? 'success' : listing.status === 'REJECTED' ? 'danger' : 'textSecondary'}
          >
            {t(`thrift.status.${listing.status}`)}
          </AppText>
        </View>
      </Pressable>
      {listing.reviewNote ? (
        <AppText variant="caption" color="textSecondary">
          {listing.reviewNote}
        </AppText>
      ) : null}
      <View style={styles.actions}>
        {live ? (
          <Button
            compact
            variant="tonal"
            label={t('thrift.markSold')}
            loading={sold.isPending}
            onPress={() => setAsking('sold')}
          />
        ) : null}
        <Button
          compact
          variant="secondary"
          label={t('thrift.remove')}
          loading={remove.isPending}
          onPress={() => setAsking('remove')}
        />
      </View>
      {asking ? (
        <ConfirmDialog
          title={t(`thrift.confirm.${asking}.title`)}
          body={t(`thrift.confirm.${asking}.body`)}
          action={t(asking === 'sold' ? 'thrift.markSold' : 'thrift.remove')}
          friendly={asking === 'sold'}
          onConfirm={confirm}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { borderWidth: 1, padding: 12, gap: 10 },
  line: { flexDirection: 'row', gap: 12 },
  photo: { width: 72, height: 90 },
  words: { flex: 1, gap: 4, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
});
