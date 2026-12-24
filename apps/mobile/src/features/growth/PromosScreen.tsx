import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';
import { openLink } from './open-link';
import { type Promo, usePromos } from './queries';

/** Offers and news from the team, for this city. */
export function PromosScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const promos = usePromos();
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('promos.title')} />
      <PagedList
        query={promos}
        keyOf={(promo) => promo.id}
        render={(promo) => <PromoCard promo={promo} />}
        emptyIcon="pricetag-outline"
        emptyText={t('promos.empty')}
      />
    </View>
  );
}

function PromoCard({ promo }: { promo: Promo }) {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const { link } = promo;
  return (
    <Pressable
      accessibilityRole={link ? 'link' : undefined}
      accessibilityLabel={link ? promo.title : undefined}
      disabled={!link}
      onPress={() => link && openLink(link)}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      {promo.imageUrl ? (
        <Image
          source={mediaSource(promo.imageUrl)}
          style={[styles.picture, { backgroundColor: colors.surfaceMuted }]}
          contentFit="contain"
          transition={150}
        />
      ) : null}
      <View
        style={[
          styles.chip,
          promo.imageUrl ? styles.over : styles.inline,
          { backgroundColor: colors.success },
        ]}
      >
        <AppText variant="label" color="textOnPrimary">
          {t('promos.offer')}
        </AppText>
      </View>
      <View style={styles.words}>
        <AppText variant="heading">{promo.title}</AppText>
        {promo.body ? <AppText color="textSecondary">{promo.body}</AppText> : null}
        <AppText variant="caption" color="textSecondary">
          {t('promos.until', {
            date: new Date(promo.endsAt).toLocaleDateString(i18n.language, {
              day: 'numeric',
              month: 'long',
            }),
          })}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { borderWidth: 1, overflow: 'hidden' },
  picture: { width: '100%', aspectRatio: 16 / 9 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  over: { position: 'absolute', top: 12, start: 12 },
  inline: { alignSelf: 'flex-start', marginTop: 14, marginStart: 14 },
  words: { padding: 14, gap: 6 },
});
