import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { flattenPages } from '@/lib/paging';
import { useSettled } from '@/lib/use-settled';
import { useTheme } from '@/theme/theme';
import { type Gif, useGifs } from './queries';

/** Pick a GIF: what is popular, or a search. Mount it while it is open. */
export function GifSheet({ onPick, onClose }: { onPick: (gif: Gif) => void; onClose: () => void }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState('');
  const gifs = useGifs(useSettled(typed.trim()));

  return (
    <AppModal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ScreenHeader close title={t('gifs.title')} onBack={onClose} />
        <View style={{ paddingHorizontal: layout.screenPadding, paddingBottom: 10 }}>
          <TextField
            hideLabel
            icon="search-outline"
            label={t('gifs.search')}
            placeholder={t('gifs.search')}
            value={typed}
            onChangeText={setTyped}
            maxLength={50}
          />
        </View>
        <FlatList
          data={flattenPages(gifs.data)}
          // The library repeats itself between pages now and then.
          keyExtractor={(gif, index) => `${gif.id}:${index}`}
          numColumns={2}
          columnWrapperStyle={styles.gap}
          contentContainerStyle={[
            styles.gap,
            { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 40 },
          ]}
          keyboardShouldPersistTaps="handled"
          onEndReached={() =>
            gifs.hasNextPage && !gifs.isFetchingNextPage && void gifs.fetchNextPage()
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title || t('gifs.title')}
              onPress={() => onPick(item)}
              style={styles.cell}
            >
              <Image
                source={item.url}
                style={[
                  styles.gif,
                  { borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
                ]}
                contentFit="cover"
                recyclingKey={item.id}
              />
            </Pressable>
          )}
          ListFooterComponent={
            gifs.isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : undefined
          }
          ListEmptyComponent={<ListStatus query={gifs} emptyText={t('gifs.none')} />}
        />
        {/* Giphy asks for its name wherever its library is searched. */}
        <AppText
          variant="label"
          color="textSecondary"
          align="center"
          style={{ paddingVertical: 6, paddingBottom: insets.bottom + 6 }}
        >
          Powered by GIPHY
        </AppText>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  gap: { gap: 8 },
  // An odd one at the end keeps to its half.
  cell: { flex: 1, maxWidth: '49%' },
  gif: { width: '100%', aspectRatio: 1 },
});
