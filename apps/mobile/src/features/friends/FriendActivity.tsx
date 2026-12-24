import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { firstName } from '@/features/home/greeting';
import { useAge } from '@/features/posts/parts';
import { pieces, plain } from '@/lib/tagged';
import { useTheme } from '@/theme/theme';
import { useFriendActivity } from './queries';

const ICON = { circle: 'people', event: 'calendar' } as const;

/** Home: what my friends joined this week. Nothing at all while there is nothing to show. */
export function FriendActivity() {
  const { colors, fontFamily, radius } = useTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const age = useAge(true);
  const items = useFriendActivity().data?.items ?? [];
  if (items.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {items.map(({ kind, refId, name, user, at }) => {
        const sentence = t(`home.friendActivity.${kind}`, { person: firstName(user.displayName) });
        return (
          <Pressable
            key={`${kind}:${refId}:${user.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${plain(sentence)} ${name}`}
            onPress={() => router.push(`/${kind}s/${refId}` as Href)}
            style={[
              styles.card,
              {
                width: Math.round(width * 0.6),
                borderRadius: radius.lg,
                experimental_backgroundImage: `linear-gradient(135deg, ${colors.tileBlue}66, ${colors.primarySoft})`,
              },
            ]}
          >
            <View style={styles.top}>
              <Avatar uri={user.photoUrl} name={user.displayName} size={40} />
              <View style={[styles.chip, { backgroundColor: `${colors.tileBlue}99` }]}>
                <Ionicons name={ICON[kind]} size={13} color={colors.primary} />
                <AppText
                  variant="caption"
                  color="primary"
                  style={{ fontFamily: fontFamily.semibold }}
                >
                  {`${t(`notifications.tags.${kind}`)} · ${age(at)}`}
                </AppText>
              </View>
            </View>
            <AppText numberOfLines={1}>
              {pieces(sentence).map(({ text, tag }, index) => (
                <AppText key={index} color={tag ? 'primary' : 'text'}>
                  {text}
                </AppText>
              ))}
            </AppText>
            <AppText variant="heading" numberOfLines={2}>
              {name}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 12 },
  card: { padding: 14, gap: 6 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
});
