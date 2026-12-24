import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { PersonRow } from './components';
import { useRemoveConnection, useSentRequests } from './queries';

/** A section that opens in place: the connection requests I am still waiting on, with Cancel. */
export function SentRequests() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const sent = useSentRequests();
  const cancel = useRemoveConnection();
  const items = flattenPages(sent.data);

  return (
    <View style={[styles.section, { borderTopColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((on) => !on)}
        style={styles.head}
      >
        <View style={styles.flex}>
          <AppText variant="heading">{t('edit.sentRequests')}</AppText>
          <AppText variant="caption" color="textSecondary">
            {t('edit.sentRequestsHint')}
          </AppText>
        </View>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.textSecondary}
        />
      </Pressable>
      {open ? (
        items.length === 0 ? (
          <ListStatus query={sent} emptyText={t('connections.empty.sent')} />
        ) : (
          <>
            {items.map((item) => (
              <PersonRow key={item.id} user={item.user}>
                <Button
                  compact
                  variant="secondary"
                  label={t('friends.cancel')}
                  onPress={() => cancel.mutate(item.id)}
                />
              </PersonRow>
            ))}
            {sent.hasNextPage ? (
              <Button
                variant="secondary"
                label={t('edit.showMore')}
                loading={sent.isFetchingNextPage}
                onPress={() => void sent.fetchNextPage()}
              />
            ) : null}
          </>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
});
