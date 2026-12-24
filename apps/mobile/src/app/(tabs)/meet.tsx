import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Empty } from '@/features/meet/Empty';
import { ForYou } from '@/features/meet/ForYou';
import { shareLocation } from '@/features/meet/location';
import { MeetHeader } from '@/features/meet/MeetHeader';
import { useMeetStatus } from '@/features/meet/queries';
import { useSettings } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';

/** One position per launch is enough for "so many km away". */
let positionSent = false;

export default function MeetScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const status = useMeetStatus().data;
  const sharing = useSettings().data?.shareDistance ?? false;

  useEffect(() => {
    if (!sharing || positionSent) return;
    positionSent = true;
    void shareLocation(false)
      .then((sent) => {
        if (sent) void client.invalidateQueries({ queryKey: ['meet', 'deck'] });
      })
      // No position today (location off): distances from before stay.
      .catch(() => undefined);
  }, [sharing, client]);

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom,
        },
      ]}
    >
      <MeetHeader />
      {status && !status.hasPhoto ? (
        <View style={[styles.body, { paddingHorizontal: layout.screenPadding }]}>
          <Empty
            icon="camera-outline"
            title={t('meet.noPhoto.title')}
            body={t('meet.noPhoto.body')}
            action={t('meet.noPhoto.action')}
            onAction={() => router.push('/profile/edit')}
          />
        </View>
      ) : (
        <View style={styles.body}>
          <ForYou />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1, paddingTop: 8 },
});
