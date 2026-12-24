import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { GameIcon } from '@/features/games/GameIcon';
import { useTheme } from '@/theme/theme';
import { type Recap, useRecap } from './queries';

type Person = Recap['mostActive'][number];

const CITY_NUMBERS = [
  ['newMembers', 'person-add-outline'],
  ['events', 'ticket-outline'],
  ['guests', 'people-outline'],
  ['posts', 'chatbubble-outline'],
  ['plans', 'calendar-outline'],
  ['games', 'game-controller-outline'],
] as const;
const MY_NUMBERS = [
  ['events', 'ticket-outline'],
  ['connections', 'people-outline'],
  ['gamesWon', 'trophy-outline'],
  ['messages', 'chatbubbles-outline'],
] as const;

/** The week that was: the city in numbers, who stood out, and my own part, which only I see. */
export function RecapScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const query = useRecap();
  const recap = query.data?.recap;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('recap.title')} />
      {recap ? (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor={colors.primary}
            />
          }
        >
          <Loaded recap={recap} />
        </ScrollView>
      ) : (
        <ListStatus
          query={query}
          emptyIcon="stats-chart-outline"
          emptyTitle={t('recap.emptyTitle')}
          emptyText={t('recap.empty')}
        />
      )}
    </View>
  );
}

function Loaded({ recap }: { recap: Recap }) {
  const { t, i18n } = useTranslation();
  // Dates without a time: read as noon, so that no time zone moves them to the day before.
  const day = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(i18n.language, {
      day: 'numeric',
      month: 'short',
    });
  const { mine } = recap;

  return (
    <>
      <View style={styles.titles}>
        <AppText variant="display">{t('recap.city', { city: recap.city })}</AppText>
        <AppText color="textSecondary">{`${day(recap.weekStart)} – ${day(recap.weekEnd)}`}</AppText>
      </View>

      <Section title={t('recap.mine')} note={t('recap.onlyYou')}>
        <View style={styles.grid}>
          {MY_NUMBERS.map(([key, icon]) => (
            <Figure key={key} icon={icon} value={mine[key]} label={t(`recap.numbers.${key}`)} />
          ))}
        </View>
        {mine.closest ? (
          <PersonLine
            person={mine.closest.user}
            words={t('recap.closest', { count: mine.closest.messages })}
          />
        ) : null}
      </Section>

      <Section title={t('recap.around')}>
        <View style={styles.grid}>
          {CITY_NUMBERS.map(([key, icon]) => (
            <Figure
              key={key}
              icon={icon}
              value={recap.numbers[key]}
              label={t(`recap.numbers.${key}`)}
            />
          ))}
        </View>
      </Section>

      {recap.mostActive.length > 0 ? (
        <Section title={t('recap.mostActive')}>
          {recap.mostActive.map((person) => (
            <PersonLine key={person.id} person={person} />
          ))}
        </Section>
      ) : null}

      {recap.champions.length > 0 ? (
        <Section title={t('recap.champions')}>
          {recap.champions.map(({ type, wins, user }) => (
            <PersonLine
              key={type}
              person={user}
              words={t('recap.wins', { count: wins, game: t(`games.names.${type}`) })}
              right={<GameIcon type={type} size={40} />}
            />
          ))}
        </Section>
      ) : null}
    </>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="title">{title}</AppText>
      {note ? (
        <AppText variant="caption" color="textSecondary">
          {note}
        </AppText>
      ) : null}
      {children}
    </View>
  );
}

function Figure({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: number;
  label: string;
}) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  return (
    <Card style={styles.figure}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <AppText variant="title">{value.toLocaleString(i18n.language)}</AppText>
      <AppText variant="caption" color="textSecondary">
        {label}
      </AppText>
    </Card>
  );
}

function PersonLine({
  person,
  words,
  right,
}: {
  person: Person;
  words?: string;
  right?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={person.displayName}
      onPress={() => router.push(`/users/${person.id}` as Href)}
      style={styles.person}
    >
      <Avatar uri={person.photoUrl} name={person.displayName} size={44} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {person.displayName}
        </AppText>
        {words ? (
          <AppText variant="caption" color="textSecondary">
            {words}
          </AppText>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 26, paddingTop: 4 },
  titles: { gap: 4 },
  section: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Two to a row, whatever the width of the phone.
  figure: { flexGrow: 1, flexBasis: '45%', gap: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
});
