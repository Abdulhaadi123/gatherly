import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { COMPLIMENTS } from './kinds';
import { type Guest, useCompliment, useEventPeople } from './queries';

/** After an event: the people who were there, and something nice to say to each. */
export function EventCompliments({ eventId }: { eventId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const people = useEventPeople(eventId);
  const give = useCompliment(eventId);
  const [to, setTo] = useState<Guest['user'] | null>(null);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('compliments.give')} />
      <AppText
        color="textSecondary"
        style={[styles.intro, { paddingHorizontal: layout.screenPadding }]}
      >
        {t('compliments.intro')}
      </AppText>
      <PagedList
        query={people}
        gap={0}
        keyOf={({ user }) => user.id}
        render={({ user, given }) => (
          <PersonRow user={user}>
            {given ? (
              <AppText variant="caption" color="success">
                {t(`compliments.kinds.${given}`)}
              </AppText>
            ) : (
              <Button
                compact
                variant="tonal"
                label={t('compliments.say')}
                loading={give.isPending && give.variables.userId === user.id}
                onPress={() => setTo(user)}
              />
            )}
          </PersonRow>
        )}
        emptyText={t('compliments.nobody')}
      />
      {to ? (
        <ActionSheet
          title={t('compliments.to', { name: to.displayName })}
          onClose={() => setTo(null)}
          actions={COMPLIMENTS.map(({ kind, icon }) => ({
            icon,
            label: t(`compliments.kinds.${kind}`),
            onPress: () => {
              setTo(null);
              give.mutate({ userId: to.id, kind }, { onError: sayError });
            },
          }))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 }, intro: { paddingBottom: 12 } });
