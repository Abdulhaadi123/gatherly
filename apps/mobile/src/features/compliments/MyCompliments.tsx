import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useAge } from '@/features/posts/parts';
import { useTheme } from '@/theme/theme';
import { iconOf } from './kinds';
import { type Compliment, useMyCompliments } from './queries';

/** What people who met me at events said. Who said it is a Premium extra. */
export function MyCompliments() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useMyCompliments();
  const first = list.data?.pages[0];
  const locked = first !== undefined && first.items.length > 0 && !first.seesWho;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('compliments.title')} />
      {locked ? (
        <View style={[styles.offer, { marginHorizontal: layout.screenPadding }]}>
          <AppText color="textSecondary">{t('compliments.locked')}</AppText>
          <Button
            compact
            variant="tonal"
            icon="sparkles-outline"
            label={t('compliments.seeWho')}
            onPress={() => router.push('/meet/premium' as Href)}
          />
        </View>
      ) : null}
      <PagedList
        query={list}
        keyOf={(item) => item.id}
        render={(item) => <Row compliment={item} />}
        emptyIcon="sparkles-outline"
        emptyText={t('compliments.empty')}
      />
    </View>
  );
}

function Row({ compliment: { kind, event, from, createdAt } }: { compliment: Compliment }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const age = useAge();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push((from ? `/users/${from.id}` : `/events/${event.id}`) as Href)}
    >
      <Card style={styles.row}>
        <View style={[styles.disc, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name={iconOf(kind)} size={22} color={colors.primary} />
        </View>
        <View style={styles.words}>
          <AppText variant="bodyStrong">{t(`compliments.kinds.${kind}`)}</AppText>
          <AppText variant="caption" color="textSecondary">
            {t('compliments.from', {
              name: from?.displayName ?? t('compliments.someone'),
              event: event.title,
            })}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {age(createdAt)}
          </AppText>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  offer: { gap: 10, alignItems: 'flex-start', paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
});
