import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  I18nManager,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/rows';
import { errorKey } from '@/features/auth/errors';
import { useMe } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { useEventTime } from './EventCard';
import { useEvents } from './queries';

/** Before the form: start from nothing, or from one of my own finished events. */
export function EventStart({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation();
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const [choosing, setChoosing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (choosing) setChoosing(false);
        return choosing;
      });
      return () => back.remove();
    }, [choosing]),
  );

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingHorizontal: layout.screenPadding,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={8}
        onPress={() => (choosing ? setChoosing(false) : router.back())}
        style={[styles.back, { minHeight: layout.minTouchTarget }]}
      >
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          size={26}
          color={colors.text}
        />
      </Pressable>
      <AppText variant="title" accessibilityRole="header">
        {t(choosing ? 'events.create.choosePast' : 'events.create.startTitle')}
      </AppText>
      {choosing ? (
        <PastEvents onNew={onNew} />
      ) : (
        <>
          <Button label={t('events.create.startNew')} onPress={onNew} />
          <Button
            variant="secondary"
            label={t('events.create.duplicate')}
            onPress={() => setChoosing(true)}
          />
          <AppText variant="caption" color="textSecondary">
            {t('events.create.duplicateHint')}
          </AppText>
        </>
      )}
    </View>
  );
}

/** The ones I hosted myself that are over; a co-host cannot copy somebody else's event. */
function PastEvents({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const time = useEventTime();
  const me = useMe().data;
  const events = useEvents({ hostId: me?.id, when: 'past' }, me !== undefined);

  if (events.isPending) return <ActivityIndicator color={colors.primary} />;
  const items = flattenPages(events.data);
  if (events.isError || items.length === 0)
    return (
      <>
        <AppText color="textSecondary">
          {t(events.isError ? errorKey(events.error) : 'events.create.noPast')}
        </AppText>
        {events.isError ? (
          <Button label={t('common.retry')} onPress={() => void events.refetch()} />
        ) : (
          <Button label={t('events.create.startNew')} onPress={onNew} />
        )}
      </>
    );
  return (
    <FlatList
      data={items}
      keyExtractor={(event) => event.id}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      onEndReached={() =>
        events.hasNextPage && !events.isFetchingNextPage && void events.fetchNextPage()
      }
      onEndReachedThreshold={0.5}
      renderItem={({ item }) => (
        <ListRow
          title={item.title}
          subtitle={time(item.startsAt)}
          onPress={() => router.setParams({ from: item.id })}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 14 },
  back: { alignSelf: 'flex-start', justifyContent: 'center' },
});
