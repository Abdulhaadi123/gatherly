import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';

/** Rounded tag ("Photography", "Coffee"). */
export function Tag({ label }: { label: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.tag, { backgroundColor: colors.primarySoft, borderRadius: radius.pill }]}>
      <AppText variant="caption" color="primary" style={{ fontFamily: undefined }}>
        {label}
      </AppText>
    </View>
  );
}

/** Big photo at the top of a profile, or a soft block with initials when there is none. */
export function ProfileHero({
  uri,
  name,
  children,
}: {
  uri: string | null;
  name: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const initial = name.trim()[0]?.toUpperCase() ?? '?';
  return (
    <View style={[styles.hero, { backgroundColor: colors.primarySoft }]}>
      {uri ? (
        <Image
          source={mediaSource(uri)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          accessibilityLabel={name}
        />
      ) : (
        <AppText variant="display" color="primary" style={styles.initial}>
          {initial}
        </AppText>
      )}
      {children}
    </View>
  );
}

interface AboutProps {
  bio: string | null;
  university: string | null;
  workplace: string | null;
  teach: string[];
  learn: string[];
  prompts: { question: string; answer: string }[];
  interests: string[];
}

/** The read-only body shared by my profile and other people's profiles. */
export function ProfileAbout({
  bio,
  university,
  workplace,
  teach,
  learn,
  prompts,
  interests,
}: AboutProps) {
  const { t } = useTranslation();
  const work = [university, workplace].filter(Boolean).join(' · ');

  return (
    <View style={styles.sections}>
      {bio ? (
        <Card>
          <AppText variant="label" color="textSecondary">
            {t('profile.about')}
          </AppText>
          <AppText variant="body" style={{ marginTop: 6 }}>
            {bio}
          </AppText>
          {work ? (
            <AppText variant="caption" color="textSecondary" style={{ marginTop: 8 }}>
              {work}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      {teach.length > 0 ? <TagCard title={t('profile.canTeach')} tags={teach} /> : null}
      {learn.length > 0 ? <TagCard title={t('profile.wantToLearn')} tags={learn} /> : null}

      {prompts.map((p) => (
        <Card key={p.question}>
          <AppText variant="caption" color="textSecondary">
            {p.question}
          </AppText>
          <AppText variant="heading" style={{ marginTop: 4 }}>
            {p.answer}
          </AppText>
        </Card>
      ))}

      {interests.length > 0 ? <TagCard title={t('profile.interests')} tags={interests} /> : null}
    </View>
  );
}

function TagCard({ title, tags }: { title: string; tags: string[] }) {
  return (
    <Card>
      <AppText variant="label" color="textSecondary">
        {title}
      </AppText>
      <View style={styles.tags}>
        {tags.map((tag) => (
          <Tag key={tag} label={tag} />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: {
    width: '100%',
    aspectRatio: 1,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontSize: 96, lineHeight: 112 },
  sections: { gap: 12 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tag: { paddingHorizontal: 12, paddingVertical: 6 },
});
