import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { useAttendees, useDecideAttendee } from './queries';

const TABS = ['requested', 'payment_pending', 'confirmed'] as const;

/** The hosts' view: who asked, who still has to pay, who is coming. */
export function GuestList({ eventId }: { eventId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<(typeof TABS)[number]>('requested');
  const list = useAttendees(eventId, tab);
  const decide = useDecideAttendee(eventId);
  const answer = (registrationId: string, decision: 'accept' | 'decline') =>
    decide.mutate({ registrationId, decision }, { onError: (e) => Alert.alert(t(errorKey(e))) });

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('events.guests')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map((key) => (
          <Chip
            key={key}
            soft
            label={t(`events.guestTabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      <PagedList
        query={list}
        keyOf={(row) => row.registrationId}
        emptyText={t('events.noGuests')}
        render={(row) => (
          <Card style={styles.card}>
            <View style={styles.person}>
              <Avatar uri={row.user.photoUrl} name={row.user.displayName} size={44} />
              <AppText variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                {row.user.displayName}
              </AppText>
            </View>
            {tab !== 'confirmed' ? (
              <View style={styles.buttons}>
                {tab === 'requested' ? (
                  <View style={styles.flex}>
                    <Button
                      compact
                      label={t('events.accept')}
                      onPress={() => answer(row.registrationId, 'accept')}
                    />
                  </View>
                ) : null}
                <View style={styles.flex}>
                  <Button
                    compact
                    variant="secondary"
                    label={t('events.decline')}
                    onPress={() => answer(row.registrationId, 'decline')}
                  />
                </View>
              </View>
            ) : null}
          </Card>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  card: { gap: 10 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  buttons: { flexDirection: 'row', gap: 10 },
});
