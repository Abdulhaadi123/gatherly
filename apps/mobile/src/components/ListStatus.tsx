import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';

interface Props {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  /** Shown when the list loaded and is empty. */
  emptyText: string;
  /** Drawn large above the words, on a page that is all about this list. */
  emptyIcon?: keyof typeof Ionicons.glyphMap;
  emptyTitle?: string;
  /** A way to make the first one. */
  emptyAction?: { label: string; onPress: () => void };
}

/**
 * What stands in place of a list with nothing in it: still loading, could not be loaded (with a way
 * to try again), or really empty. A failed list must never claim to be empty.
 */
export function ListStatus({ query, emptyText, emptyIcon, emptyTitle, emptyAction }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  if (query.isPending) return <ActivityIndicator color={colors.primary} style={styles.spinner} />;
  if (query.isError)
    return (
      <View style={styles.message}>
        <AppText color="textSecondary" align="center">
          {t(errorKey(query.error))}
        </AppText>
        <Button label={t('common.retry')} onPress={() => void query.refetch()} />
      </View>
    );
  return (
    <View style={styles.empty}>
      {emptyIcon ? (
        <View style={[styles.disc, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name={emptyIcon} size={44} color={colors.primary} />
        </View>
      ) : null}
      {emptyTitle ? (
        <AppText variant="title" align="center">
          {emptyTitle}
        </AppText>
      ) : null}
      <AppText color="textSecondary" align="center">
        {emptyText}
      </AppText>
      {emptyAction ? <Button {...emptyAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  spinner: { margin: 28 },
  message: { alignItems: 'center', gap: 12, paddingTop: 36 },
  empty: { alignItems: 'center', gap: 12, marginTop: 48, paddingHorizontal: 24 },
  disc: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
});
