import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList, type PagedSource } from '@/components/PagedList';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type Person, PersonRow } from './components';

type Answer = { userId: string; decision: 'accept' | 'decline' };

interface Props {
  title: string;
  emptyText: string;
  list: PagedSource<{ user: Person }>;
  decide: {
    isPending: boolean;
    variables: Answer | undefined;
    mutate: (answer: Answer, options: { onError: (error: unknown) => void }) => void;
  };
}

/** People waiting for a yes or no: to join a circle, or a plan. */
export function JoinRequests({ title, emptyText, list, decide }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const busy = decide.isPending ? decide.variables?.userId : undefined;
  const answer = (userId: string, decision: Answer['decision']) =>
    decide.mutate({ userId, decision }, { onError: sayError });

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={title} />
      <PagedList
        query={list}
        gap={0}
        keyOf={(item) => item.user.id}
        render={(item) => (
          <PersonRow user={item.user}>
            <View style={styles.actions}>
              <Button
                compact
                label={t('friends.accept')}
                loading={busy === item.user.id}
                onPress={() => answer(item.user.id, 'accept')}
              />
              <Button
                compact
                variant="secondary"
                label={t('friends.decline')}
                disabled={busy === item.user.id}
                onPress={() => answer(item.user.id, 'decline')}
              />
            </View>
          </PersonRow>
        )}
        emptyText={emptyText}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  actions: { flexDirection: 'row', gap: 8 },
});
