import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { LikedYou } from '@/features/meet/LikedYou';
import { MeetTabs } from '@/features/meet/MeetTabs';
import { useMeetStatus } from '@/features/meet/queries';
import { useTheme } from '@/theme/theme';

/** "Liked you", opened from Meet or from the notification that someone did. */
export default function LikedYouScreen() {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const likedYou = useMeetStatus().data?.likedYouCount ?? 0;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/meet'));

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title="" onBack={back} />
      <View style={{ paddingHorizontal: layout.screenPadding }}>
        <MeetTabs active="liked" likedYou={likedYou} onTab={back} />
      </View>
      <LikedYou />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
