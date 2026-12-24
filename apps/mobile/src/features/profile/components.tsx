import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { TrustInfo } from '@/features/trust/TrustInfo';
import { VerifiedTick } from '@/components/ui/VerifiedTick';
import { useTheme } from '@/theme/theme';
import { fontFamily } from '@/theme/tokens';
import { mediaSource } from '@/lib/media';

interface HeroProps {
  uri: string | null;
  name: string;
  ageRange?: string | null;
  city?: string | null;
  verified?: boolean;
  /** The trust score; "New" while nobody has given one. */
  trust?: { average: number; count: number };
  /**
   * `fade`: my own profile, the photo dissolves into the page.
   * `scrim`: somebody else's, white words on a shaded photo.
   */
  look: 'fade' | 'scrim';
  /** Buttons that float on the photo. */
  children?: React.ReactNode;
}

/** Width over height of the picture at the top of a profile. */
export const PROFILE_HERO_RATIO = 0.76;

/** The big photo at the top of a profile with the person's name written over it. */
export function ProfileHero({
  uri,
  name,
  ageRange,
  city,
  verified,
  trust,
  look,
  children,
}: HeroProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [explaining, setExplaining] = useState(false);
  const scrim = look === 'scrim' && uri !== null;
  const textColor = scrim ? 'textOnPrimary' : 'text';
  const icon = scrim ? colors.textOnPrimary : colors.textSecondary;
  const shade = scrim
    ? 'linear-gradient(to bottom, rgba(0,0,0,0) 55%, rgba(0,0,0,0.75) 100%)'
    : `linear-gradient(to bottom, ${colors.background}00 58%, ${colors.background} 100%)`;

  return (
    <View
      style={[
        styles.hero,
        { backgroundColor: colors.primarySoft },
        look === 'scrim' && styles.rounded,
      ]}
    >
      {uri ? (
        <Image
          source={mediaSource(uri)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          accessibilityLabel={name}
        />
      ) : (
        <View style={styles.center}>
          <AppText variant="display" color="primary" style={styles.initial}>
            {name.trim()[0]?.toUpperCase() ?? '?'}
          </AppText>
        </View>
      )}
      <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: shade }]} />

      <View style={styles.words}>
        <View style={styles.row}>
          <AppText variant="display" color={textColor} numberOfLines={1} style={styles.name}>
            {name}
          </AppText>
          {verified ? <VerifiedTick size={24} /> : null}
          {ageRange ? (
            <AppText variant="title" color={textColor} style={styles.age}>
              {`· ${ageRange}`}
            </AppText>
          ) : null}
        </View>
        <View style={styles.row}>
          {city ? (
            <>
              <Ionicons name="location-outline" size={16} color={icon} />
              <AppText variant="bodyStrong" color={textColor}>
                {city}
              </AppText>
            </>
          ) : null}
          {trust ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                trust.count > 0
                  ? `${t('trust.heroLabel', { average: trust.average.toFixed(1) })}. ${t('users.ratedBy', { count: trust.count })}`
                  : t('profile.newNoRatings')
              }
              hitSlop={12}
              onPress={() => setExplaining(true)}
            >
              <AppText variant="caption" color={textColor}>
                {trust.count > 0
                  ? `· ★ ${trust.average.toFixed(1)} (${trust.count})`
                  : `· ${t('trust.new')}`}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
      {children}
      <TrustInfo visible={explaining} onClose={() => setExplaining(false)} />
    </View>
  );
}

/** A small heading with a row of rounded tags: interests, things to teach, things to learn. */
export function ChipSection({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  /** `skill`: what they can teach (green). `learn`: what they want to learn (orange). */
  tone: 'interest' | 'skill' | 'learn';
}) {
  const { colors, radius } = useTheme();
  if (items.length === 0) return null;
  const skill = tone !== 'interest';
  const ink = tone === 'skill' ? 'success' : tone === 'learn' ? 'warning' : 'primary';
  const ground =
    tone === 'skill'
      ? colors.successSoft
      : tone === 'learn'
        ? colors.warningSoft
        : colors.primarySoft;
  return (
    <View style={styles.section}>
      <AppText variant={skill ? 'label' : 'bodyStrong'} color="textSecondary">
        {title}
      </AppText>
      <View style={styles.tags}>
        {items.map((item) => (
          <View
            key={item}
            style={[
              styles.tag,
              {
                backgroundColor: ground,
                borderRadius: radius.pill,
              },
            ]}
          >
            {skill ? <Ionicons name="shapes-outline" size={14} color={colors[ink]} /> : null}
            <AppText variant="bodyStrong" color={ink}>
              {item}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The large "About me" card. `quote` puts a big quotation mark above it, as on Meet. */
export function AboutCard({
  text,
  detail,
  quote,
}: {
  text: string;
  detail?: string;
  quote?: boolean;
}) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.about, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}>
      {quote ? (
        <AppText variant="display" color="primary" style={styles.quote} aria-hidden>
          {'“'}
        </AppText>
      ) : null}
      <AppText variant="caption" color="textSecondary">
        {t('profile.aboutMe')}
      </AppText>
      <AppText variant="title">{text}</AppText>
      {detail ? (
        <AppText variant="caption" color="textSecondary">
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

/** One answered conversation starter. */
export function PromptCard({ question, answer }: { question: string; answer: string }) {
  return (
    <Card>
      <AppText variant="caption" color="textSecondary">
        {question}
      </AppText>
      <AppText variant="heading" style={styles.answer}>
        {answer}
      </AppText>
    </Card>
  );
}

/** The row that leads to somebody's posts and comments. */
export function ActivityRow({ href }: { href: Href }) {
  const { t } = useTranslation();
  return (
    <RowGroup>
      <ListRow
        icon="chatbubbles-outline"
        title={t('profile.postsAndComments')}
        subtitle={t('profile.viewActivity')}
        onPress={() => router.push(href)}
        last
      />
    </RowGroup>
  );
}

interface FactsProps {
  city: string | null;
  ageRange: string | null;
  memberSince: string;
}

/** Closing a profile: where they live, their age range and the month they joined. */
export function ProfileFacts({ city, ageRange, memberSince }: FactsProps) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const joined = new Date(memberSince).toLocaleDateString(i18n.language, {
    month: 'short',
    year: 'numeric',
  });
  const facts = [
    city ? { icon: 'location-outline' as const, text: city } : null,
    ageRange ? { icon: 'gift-outline' as const, text: ageRange } : null,
    { icon: 'calendar-outline' as const, text: t('profile.joined', { date: joined }) },
  ].filter((fact) => fact !== null);
  return (
    <View style={styles.facts}>
      {facts.map((fact) => (
        <View
          key={fact.icon}
          style={[styles.fact, { backgroundColor: colors.surface, borderRadius: radius.pill }]}
        >
          <Ionicons name={fact.icon} size={15} color={colors.primary} />
          <AppText variant="bodyStrong">{fact.text}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  hero: {
    width: '100%',
    aspectRatio: PROFILE_HERO_RATIO,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  rounded: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 96, lineHeight: 112 },
  words: { paddingHorizontal: 20, paddingBottom: 16, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1 },
  age: { fontFamily: fontFamily.regular },
  section: { gap: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  about: { padding: 20, gap: 8 },
  quote: { fontSize: 44, lineHeight: 40, marginBottom: -6 },
  answer: { marginTop: 4 },
});
