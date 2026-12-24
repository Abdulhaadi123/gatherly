import Ionicons from '@expo/vector-icons/Ionicons';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { useTheme } from '@/theme/theme';

interface ActivityCardProps {
  picture: string | null;
  name: string;
  /** A small line above the name, and one under it. */
  over?: string;
  under?: string;
  /** A person, with whom I talk; without it, a circle with its square picture. */
  person?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** One person or circle on "Your activity". */
export function ActivityCard({
  picture,
  name,
  over,
  under,
  person = false,
  disabled,
  onPress,
}: ActivityCardProps) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[over, name, under].filter(Boolean).join(', ')}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.card,
        { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg },
      ]}
    >
      <View>
        <Avatar uri={picture} name={name} size={person ? 56 : 50} square={!person} />
        {person ? (
          <View
            style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.surface }]}
          >
            <Ionicons name="chatbubble" size={11} color={colors.textOnPrimary} />
          </View>
        ) : null}
      </View>
      <View style={styles.words}>
        {over ? (
          <AppText variant="caption" color="textSecondary">
            {over}
          </AppText>
        ) : null}
        <AppText variant="heading" numberOfLines={1}>
          {name}
        </AppText>
        {under ? (
          <AppText variant="caption" color={person ? 'primary' : 'textSecondary'}>
            {under}
          </AppText>
        ) : null}
      </View>
      <Ionicons
        name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={colors.textSecondary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 13, borderWidth: 1 },
  badge: {
    position: 'absolute',
    end: -4,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
});
