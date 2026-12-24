import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';
import { openLink } from './open-link';
import { type Sponsor, useSupport } from './queries';

/** Helping pay for advertising: how to do it, in the team's own words, and who already does. */
export function SupportScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const support = useSupport();
  const { data } = support;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('support.title', { app: t('app.name') })} />
      {!data ? (
        <ListStatus query={support} emptyText="" />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={support.isRefetching}
              onRefresh={() => void support.refetch()}
              tintColor={colors.primary}
            />
          }
        >
          <AppText color="textSecondary">{t('support.intro')}</AppText>
          <Card style={styles.block}>
            <AppText variant="heading">{t('support.how')}</AppText>
            {/* Selectable: an account number is copied, not retyped. */}
            <AppText selectable color={data.instructions ? 'text' : 'textSecondary'}>
              {data.instructions ?? t('support.notYet')}
            </AppText>
          </Card>
          {data.sponsors.length > 0 ? (
            <View style={styles.block}>
              <AppText variant="title">{t('support.sponsors')}</AppText>
              {data.sponsors.map((sponsor) => (
                <SponsorRow key={sponsor.id} sponsor={sponsor} />
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function SponsorRow({ sponsor }: { sponsor: Sponsor }) {
  const { colors, radius } = useTheme();
  const { link } = sponsor;
  return (
    <Pressable
      accessibilityRole={link ? 'link' : undefined}
      disabled={!link}
      onPress={() => link && openLink(link)}
    >
      <Card style={styles.sponsor}>
        {sponsor.logoUrl ? (
          <Image
            source={mediaSource(sponsor.logoUrl)}
            style={[styles.logo, { borderRadius: radius.sm }]}
            contentFit="contain"
          />
        ) : (
          <Ionicons name="business-outline" size={28} color={colors.primary} />
        )}
        <AppText variant="bodyStrong" style={styles.flex}>
          {sponsor.name}
        </AppText>
        {link ? <Ionicons name="open-outline" size={18} color={colors.textSecondary} /> : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 20, paddingTop: 4 },
  block: { gap: 10 },
  sponsor: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logo: { width: 48, height: 48 },
});
