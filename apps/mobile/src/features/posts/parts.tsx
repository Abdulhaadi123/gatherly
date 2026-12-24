import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { useTheme } from '@/theme/theme';
import { ageOf } from './logic';

/** The face next to a post or comment. An anonymous author gets a neutral mark instead. */
export function AuthorAvatar({
  author,
  size = 44,
}: {
  author: { displayName: string; photoUrl: string | null } | null;
  size?: number;
}) {
  const { colors } = useTheme();
  if (author) return <Avatar uri={author.photoUrl} name={author.displayName} size={size} />;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceMuted,
      }}
    >
      <Ionicons
        name="eye-off-outline"
        size={Math.round(size * 0.48)}
        color={colors.textSecondary}
      />
    </View>
  );
}

/** Returns a function that words a timestamp: "Just now", "3 hours ago" or a date. `short`: "3h". */
export function useAge(short = false): (iso: string) => string {
  const { t, i18n } = useTranslation();
  return (iso) => {
    const age = ageOf(iso, Date.now());
    if (short && 'count' in age) return t(`posts.short.${age.unit}`, { count: age.count });
    switch (age.unit) {
      case 'now':
        return t('posts.time.now');
      case 'minutes':
        return t('posts.time.minutes', { count: age.count });
      case 'hours':
        return t('posts.time.hours', { count: age.count });
      case 'days':
        return t('posts.time.days', { count: age.count });
      case 'date':
        return new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
    }
  };
}
