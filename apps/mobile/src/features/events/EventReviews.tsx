import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { flattenPages } from '@/lib/paging';
import { say, sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import {
  type EventDetail,
  type EventReview,
  reportReview,
  useEventReviews,
  useRate,
} from './queries';

/** Shown on the page itself; the rest open in a sheet. */
const SHOWN = 5;
const MAX_REVIEW_LENGTH = 1000;
const STARS = [1, 2, 3, 4, 5];

/** What the people who came said, and the way to add my own. Only for an event that is over. */
export function EventReviews({ event }: { event: EventDetail }) {
  const { t } = useTranslation();
  const list = useEventReviews(event.id);
  const reviews = flattenPages(list.data);
  const [open, setOpen] = useState<'all' | 'write' | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const canWrite = event.myStatus === 'confirmed' || event.myStatus === 'attended';
  const writes = canWrite && event.myRating === null;
  if (reviews.length === 0 && !writes) return null;

  return (
    <Card style={styles.card}>
      <View>
        <AppText variant="title">{t('events.review.title')}</AppText>
        <AppText color="textSecondary">{t('events.review.about')}</AppText>
      </View>
      {writes ? (
        <Button
          variant="tonal"
          icon="star-outline"
          label={t('events.review.write')}
          onPress={() => setOpen('write')}
        />
      ) : null}
      {reviews.slice(0, SHOWN).map((review) => (
        <Review key={review.id} review={review} onReport={() => setReporting(review.id)} />
      ))}
      {reviews.length > SHOWN || list.hasNextPage ? (
        <Button variant="secondary" label={t('events.review.all')} onPress={() => setOpen('all')} />
      ) : null}

      <AllReviews
        visible={open === 'all'}
        reviews={reviews}
        loading={list.isFetchingNextPage}
        onEnd={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        onClose={() => setOpen(null)}
        // One sheet at a time: the reasons take this one's place.
        onReport={(id) => {
          setOpen(null);
          setReporting(id);
        }}
      />
      {open === 'write' ? <WriteReview eventId={event.id} onClose={() => setOpen(null)} /> : null}
      <ReportSheet
        visible={reporting !== null}
        onClose={() => setReporting(null)}
        send={(reason) => reportReview(event.id, reporting!, reason)}
      />
    </Card>
  );
}

function Review({ review, onReport }: { review: EventReview; onReport: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { author } = review;
  const name = author?.displayName ?? t('posts.anonymousAuthor');

  return (
    <View style={[styles.review, { borderTopColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        disabled={!author}
        onPress={() => author && router.push(`/users/${author.id}` as Href)}
      >
        <Avatar uri={author?.photoUrl} name={name} size={40} />
      </Pressable>
      <View style={styles.flex}>
        <View style={styles.top}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {name}
          </AppText>
          <View
            style={styles.stars}
            accessible
            accessibilityLabel={t('events.stars', { count: review.rating })}
          >
            {STARS.map((n) => (
              <Ionicons
                key={n}
                name={n <= review.rating ? 'star' : 'star-outline'}
                size={15}
                color={colors.warning}
              />
            ))}
          </View>
        </View>
        {review.body ? <AppText>{review.body}</AppText> : null}
        {review.isMine ? null : (
          <Pressable accessibilityRole="button" onPress={onReport} hitSlop={10}>
            <AppText variant="caption" color="textSecondary">
              {t('events.review.report')}
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function AllReviews({
  visible,
  reviews,
  loading,
  onEnd,
  onClose,
  onReport,
}: {
  visible: boolean;
  reviews: EventReview[];
  loading: boolean;
  onEnd: () => void;
  onClose: () => void;
  onReport: (reviewId: string) => void;
}) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <AppModal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View style={styles.bottom} pointerEvents="box-none">
        <View
          style={[
            styles.sheet,
            {
              maxHeight: height * 0.82,
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
            },
          ]}
        >
          <View style={styles.top}>
            <AppText variant="title" accessibilityRole="header" style={styles.flex}>
              {t('events.review.title')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={onClose}
              hitSlop={12}
            >
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>
          <FlatList
            data={reviews}
            keyExtractor={(review) => review.id}
            contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
            renderItem={({ item }) => <Review review={item} onReport={() => onReport(item.id)} />}
            onEndReached={onEnd}
            onEndReachedThreshold={0.5}
            ListFooterComponent={loading ? <ActivityIndicator color={colors.primary} /> : undefined}
          />
        </View>
      </View>
    </AppModal>
  );
}

/** Stars first, words if they want. One review for each event, so it is only sent when they say so. */
function WriteReview({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const rate = useRate(eventId);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');

  return (
    <BottomSheet visible title={t('events.review.write')} onClose={onClose}>
      <AppText color="textSecondary">{t('events.rateHost')}</AppText>
      <View style={styles.pick}>
        {STARS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={t('events.stars', { count: n })}
            accessibilityState={{ selected: n <= rating }}
            onPress={() => setRating(n)}
            hitSlop={6}
          >
            <Ionicons
              name={n <= rating ? 'star' : 'star-outline'}
              size={36}
              color={colors.accentStar}
            />
          </Pressable>
        ))}
      </View>
      <TextField
        label={t('events.review.words')}
        placeholder={t('events.review.example')}
        value={body}
        onChangeText={setBody}
        maxLength={MAX_REVIEW_LENGTH}
        multiline
        counter
      />
      <Button
        label={t('events.review.send')}
        disabled={rating === 0}
        loading={rate.isPending}
        onPress={() =>
          rate.mutate(
            { rating, body: body.trim() || undefined },
            {
              onSuccess: () => {
                onClose();
                say(t('events.rated'));
              },
              onError: sayError,
            },
          )
        }
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  flex: { flex: 1 },
  review: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stars: { flexDirection: 'row', gap: 3 },
  pick: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 6 },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: 20, paddingTop: 22, gap: 14 },
  list: { gap: 12 },
});
