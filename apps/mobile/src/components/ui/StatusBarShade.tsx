import { useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';

/**
 * For pages whose picture runs under the status bar. Once the picture has scrolled away, a solid
 * strip keeps the text below from running into the clock.
 *
 * @param pictureHeight its height as a function of the screen width
 */
export function useStatusBarShade(pictureHeight: (width: number) => number) {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const [shaded, setShaded] = useState(false);
  const after = pictureHeight(width) - top;

  return {
    scrollProps: {
      scrollEventThrottle: 32,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) =>
        setShaded(e.nativeEvent.contentOffset.y > after),
    },
    shade: shaded ? (
      <View
        pointerEvents="none"
        style={[styles.shade, { height: top, backgroundColor: colors.background }]}
      />
    ) : null,
  };
}

const styles = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
});
