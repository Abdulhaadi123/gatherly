import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type ReactNode, useRef } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { AboutCard, ChipSection, PromptCard } from '@/features/profile/components';
import { mediaSource } from '@/lib/media';
import { VerifiedTick } from '@/components/ui/VerifiedTick';
import { useTheme } from '@/theme/theme';
import type { MeetPerson } from './queries';

/** Words over a photo stay white in both themes. */
const ON_PHOTO = '#FFFFFF';
const SHADE = 'linear-gradient(to bottom, rgba(0,0,0,0) 55%, rgba(0,0,0,0.75) 100%)';
const ARROW = 44;

interface MeetProfileProps {
  person: MeetPerson;
  /** The card is as tall as the space it is given. */
  height: number;
  /** How much of what follows the photo already shows under it. */
  peek?: number;
  /** Stays over the card while the profile scrolls, such as the swipe hint. */
  overlay?: ReactNode;
  /** After everything else, such as "Message". */
  footer?: ReactNode;
}

/** One person: the photo first, everything else a scroll below it. */
export function MeetProfile({ person, height, peek = 56, overlay, footer }: MeetProfileProps) {
  const { colors, radius, shadow, fontFamily } = useTheme();
  const { t } = useTranslation();
  const scroll = useRef<ScrollViewInstance>(null);
  const [main, ...more] = person.photos;
  const work = [person.university, person.workplace].filter(Boolean).join(' · ');
  const photo = Math.max(0, height - peek);

  return (
    <View
      style={[
        styles.card,
        shadow.card,
        { height, backgroundColor: colors.surface, borderRadius: radius.lg },
      ]}
    >
      <ScrollView ref={scroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
        <View style={[styles.photoPage, { height: photo, backgroundColor: colors.primarySoft }]}>
          {main ? (
            <Image
              source={mediaSource(main)}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
              accessibilityLabel={person.displayName}
            />
          ) : null}
          <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: SHADE }]} />
          <View style={styles.words}>
            <View style={styles.row}>
              <AppText variant="display" numberOfLines={2} style={[styles.ink, styles.shrink]}>
                {person.displayName}
                {person.ageRange ? (
                  <AppText
                    variant="display"
                    style={[styles.ink, { fontFamily: fontFamily.regular }]}
                  >
                    {`, ${person.ageRange}`}
                  </AppText>
                ) : null}
              </AppText>
              {person.isPhotoVerified ? <VerifiedTick size={22} /> : null}
            </View>
            {person.city ? (
              <View style={styles.row}>
                <Ionicons name="location-outline" size={16} color={ON_PHOTO} />
                <AppText variant="bodyStrong" style={styles.ink}>
                  {person.city}
                  {person.distanceKm !== null
                    ? ` · ${t('meet.card.distance', { count: person.distanceKm })}`
                    : ''}
                </AppText>
                {person.away ? (
                  <Ionicons
                    name="airplane"
                    size={16}
                    color={ON_PHOTO}
                    accessibilityLabel={t('meet.card.away')}
                  />
                ) : null}
              </View>
            ) : null}
            {person.recentlyActive ? (
              <View style={[styles.active, { borderRadius: radius.pill }]}>
                <View style={[styles.dot, { backgroundColor: colors.success }]} />
                <AppText
                  variant="caption"
                  style={[styles.ink, styles.small, { fontFamily: fontFamily.bold }]}
                >
                  {t('meet.card.recentlyActive')}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.details}>
          {person.bio ? <AboutCard quote text={person.bio} detail={work || undefined} /> : null}
          <ChipSection tone="skill" title={t('profile.canTeach')} items={person.teach} />
          <ChipSection tone="learn" title={t('profile.wantToLearn')} items={person.learn} />
          <ChipSection tone="interest" title={t('profile.interests')} items={person.interests} />
          {person.prompts.map((p) => (
            <PromptCard key={p.question} question={p.question} answer={p.answer} />
          ))}
          {more.map((extra) => (
            <Image
              key={extra}
              source={mediaSource(extra)}
              style={[styles.photo, { borderRadius: radius.lg }]}
              contentFit="cover"
              accessibilityLabel={person.displayName}
            />
          ))}
          {footer}
        </View>

        {/* Sits across the edge of the photo and scrolls away with it. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('meet.card.scrollDown')}
          onPress={() => scroll.current?.scrollTo({ y: photo - 8, animated: true })}
          style={[styles.down, shadow.card, { top: photo, backgroundColor: colors.surface }]}
        >
          <Ionicons name="arrow-down" size={24} color={colors.primary} />
        </Pressable>
      </ScrollView>
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  photoPage: { justifyContent: 'flex-end' },
  words: { paddingHorizontal: 20, paddingBottom: 20, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  ink: { color: ON_PHOTO },
  active: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  small: { fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  down: {
    position: 'absolute',
    alignSelf: 'center',
    width: ARROW,
    height: ARROW,
    borderRadius: ARROW / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: { padding: 16, paddingTop: ARROW + 4, gap: 16 },
  photo: { width: '100%', aspectRatio: 0.8 },
});
