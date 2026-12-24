import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { mediaSource } from '@/lib/media';
import { rupees } from '@/lib/money';
import { useTheme } from '@/theme/theme';
import type { ListingCard } from './queries';

export const openListing = (id: string) => router.push(`/thrift/${id}` as Href);

/** One item in the two-column grid: its picture, price and name. */
export function ListingTile({ listing, width }: { listing: ListingCard; width: number }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${listing.title}, ${rupees(listing.priceMinor)}`}
      onPress={() => openListing(listing.id)}
      style={[
        styles.card,
        {
          width,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.lg,
        },
      ]}
    >
      <Image
        source={mediaSource(listing.photoUrl)}
        style={{ width: '100%', aspectRatio: 0.8, backgroundColor: colors.surfaceMuted }}
        contentFit="cover"
        transition={150}
        recyclingKey={listing.id}
      />
      <View style={styles.words}>
        <AppText variant="heading">{rupees(listing.priceMinor)}</AppText>
        <AppText variant="caption" color="textSecondary" numberOfLines={2}>
          {listing.title}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  words: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
});
