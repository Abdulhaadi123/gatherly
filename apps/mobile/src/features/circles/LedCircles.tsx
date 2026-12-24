import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import type { PublicProfile } from '@/features/friends/queries';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';

type Circles = PublicProfile['leads'];

/** On the profile of somebody who runs circles: how many. */
export function LeaderStory({ name, circles }: { name: string; circles: Circles }) {
  const { t } = useTranslation();
  if (circles.length === 0) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="label" color="textSecondary">
        {t('profile.story', { name: name.split(' ')[0] })}
      </AppText>
      <View>
        <AppText variant="display">{circles.length}</AppText>
        <AppText variant="caption" color="textSecondary">
          {t('profile.circlesLed', { count: circles.length })}
        </AppText>
      </View>
    </Card>
  );
}

/** And which ones, at the end of the page. */
export function LedCircles({ circles }: { circles: Circles }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  if (circles.length === 0) return null;
  return (
    <Card elevated style={styles.card}>
      <AppText variant="label" color="textSecondary" accessibilityRole="header">
        {t('profile.leads')}
      </AppText>
      {circles.map((circle) => (
        <Pressable
          key={circle.id}
          accessibilityRole="button"
          onPress={() => router.push(`/circles/${circle.id}` as Href)}
          style={[styles.row, { borderColor: colors.border, borderRadius: radius.lg }]}
        >
          <Image
            source={mediaSource(circle.coverUrl)}
            style={[styles.cover, { borderRadius: radius.md }]}
            contentFit="cover"
          />
          <View style={styles.words}>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {circle.name}
            </AppText>
            <AppText variant="small" color="textSecondary">
              {t('circles.memberCount', { count: circle.memberCount })}
            </AppText>
          </View>
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={20}
            color={colors.textSecondary}
          />
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1 },
  cover: { width: 52, height: 52 },
  words: { flex: 1, gap: 2 },
});
