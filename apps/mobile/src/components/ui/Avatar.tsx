import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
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
          source={mediaSource(uri)}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          accessibilityLabel={name}
        />
      ) : (
        <AppText
          variant="bodyStrong"
          color="primary"
          // The line has to grow with the letters, or large initials are cut off.
          style={{
            fontSize: Math.max(12, size * 0.36),
            lineHeight: Math.max(16, size * 0.46),
          }}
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
