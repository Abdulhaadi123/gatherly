import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface AvatarProps {
  uri?: string | null;
  name: string;
  size?: number;
}

/** Round photo, or the person's initials until they add one. */
export function Avatar({ uri, name, size = 44 }: AvatarProps) {
  const { colors } = useTheme();
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View
      accessibilityLabel={name}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primarySoft },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          accessibilityLabel={name}
        />
      ) : (
        <AppText
          variant="bodyStrong"
          color="primary"
          style={{ fontSize: Math.max(12, size * 0.36) }}
        >
          {initials || '?'}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
