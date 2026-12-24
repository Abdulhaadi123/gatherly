import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { RoundButton } from '@/components/ui/RoundButton';
import { Dialog } from '@/components/ui/Dialog';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useStatusBarShade } from '@/components/ui/StatusBarShade';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { errorKey } from '@/features/auth/errors';
import { commentsKey } from '@/features/comments/queries';
import { PersonRow } from '@/features/friends/components';
import { useAge } from '@/features/posts/parts';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { useSavedState, useToggleSaved } from '@/features/saved/queries';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { ChangeCover } from './ChangeCover';
import { DeletePlan } from './DeletePlan';
import { OwnerActions } from './OwnerActions';
import { planIcon, useWhat } from './PlanCard';
import { PlanFooter } from './PlanFooter';
import { PlanPicture } from './PlanPicture';
import { PlanResponses } from './PlanResponses';
import {
  type PlanDetail as Plan,
  reportPlan,
  useAnswerTag,
  useLeavePlan,
  usePlan,
} from './queries';
import { usePlanDay } from './use-plan-day';

/** The picture's width divided by its height. */
const PICTURE_RATIO = 1.14;

const leavePage = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

/** A plan's own page: what, when, who, what people ask about it, and a way to join. */
export function PlanDetail({ planId }: { planId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const plan = usePlan(planId);

  if (!plan.data)
    return (
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ScreenHeader title={t('plans.title')} />
        {plan.isError ? (
          <View style={styles.center}>
            <AppText align="center">{t(errorKey(plan.error))}</AppText>
            <Button label={t('common.back')} variant="secondary" onPress={leavePage} />
          </View>
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.center} />
        )}
      </View>
    );
  return (
    <Loaded
      plan={plan.data}
      refreshing={plan.isRefetching}
      onRefresh={() => {
        void plan.refetch();
        void client.invalidateQueries({ queryKey: commentsKey({ planId }) });
      }}
    />
  );
}

function Loaded({
  plan,
  refreshing,
  onRefresh,
}: {
  plan: Plan;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const statusBar = useStatusBarShade((width) => width / PICTURE_RATIO);
  const what = useWhat();
  const age = useAge();
  const [options, setOptions] = useState(false);
  const [reporting, setReporting] = useState(false);
  const pad = { paddingHorizontal: layout.screenPadding };
  const active = plan.status === 'ACTIVE';
  const mine = plan.myStatus === 'author';
  // Everything else is what its picture shows.
  const saysMore = plan.kind === 'SKILL_EXCHANGE' || plan.activity === 'custom';
  const share = () => void Share.share({ message: t('plans.shareMessage', { title: plan.title }) });

  // A plan is on for a week at most, so the day alone says when.
  const when = usePlanDay(active ? 'weekday' : 'full')(plan.day);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        // Being let in (or not) happens from the other person's phone.
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            progressViewOffset={insets.top}
          />
        }
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        {...statusBar.scrollProps}
      >
        <View style={[styles.picture, { borderRadius: radius.lg }]}>
          {plan.coverUrl ? (
            <ZoomableImage uri={plan.coverUrl} aspectRatio={PICTURE_RATIO} rounded={false} />
          ) : (
            <PlanPicture plan={plan} size={150} />
          )}
          <View style={[styles.back, { top: insets.top + 8, start: layout.screenPadding + 4 }]}>
            <RoundButton
              icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
              label={t('common.back')}
              onPress={leavePage}
            />
          </View>
          {mine && active ? (
            <View style={[styles.back, { top: insets.top + 8, end: layout.screenPadding + 4 }]}>
              <ChangeCover planId={plan.id} />
            </View>
          ) : null}
        </View>

        <View style={[styles.content, pad]}>
          <AppText variant="title" accessibilityRole="header">
            {plan.title}
          </AppText>
          {plan.taggedMe && active ? <Tagged plan={plan} /> : null}

          <Card style={styles.card}>
            <View style={styles.author}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={plan.author.displayName}
                onPress={() =>
                  router.push({ pathname: '/users/[id]', params: { id: plan.author.id } })
                }
                style={[styles.author, styles.flex]}
              >
                <Avatar uri={plan.author.photoUrl} name={plan.author.displayName} size={36} />
                <View style={styles.flex}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {plan.author.displayName}
                  </AppText>
                  <AppText variant="caption" color="textSecondary">
                    {age(plan.createdAt)}
                  </AppText>
                </View>
              </Pressable>
              <CardButton
                icon="paper-plane-outline"
                label={t('plans.sendToFriend')}
                onPress={share}
              />
              {/* Nothing is left to do with my own plan once it is over. */}
              {mine && !active ? null : (
                <CardButton
                  icon="ellipsis-horizontal"
                  label={t('plans.options')}
                  onPress={() => setOptions(true)}
                />
              )}
            </View>

            <View style={styles.facts}>
              <Fact label={t('plans.when')} value={when} />
              <Fact label={t('plans.where')} value={plan.area ?? t('plans.placeOpen')} />
            </View>

            <View style={styles.line}>
              <View
                style={[
                  styles.tile,
                  { backgroundColor: colors.warningSoft, borderRadius: radius.sm },
                ]}
              >
                <Ionicons name="people-outline" size={20} color={colors.warning} />
              </View>
              <AppText variant="bodyStrong" style={styles.flex}>
                {plan.friendsCount > 0
                  ? t('plans.bringing', { count: plan.friendsCount })
                  : t('plans.alone')}
              </AppText>
            </View>
            <Divider />

            {saysMore ? <Line icon={planIcon(plan)}>{what(plan)}</Line> : null}
            {plan.circle ? <Line icon="albums-outline">{plan.circle.name}</Line> : null}
            {plan.friendsOnly ? <Line icon="heart-outline">{t('plans.friendsOnly')}</Line> : null}
            {plan.firstTimersWelcome ? (
              <Line icon="happy-outline">{t('plans.firstTimers')}</Line>
            ) : null}
            {plan.area && !mine ? (
              <Line icon="location-outline">{t('plans.exactPlace')}</Line>
            ) : null}
            {!active ? (
              <Line icon="lock-closed-outline">
                {t(plan.status === 'CANCELLED' ? 'plans.cancelled' : 'plans.over')}
              </Line>
            ) : mine ? (
              <OwnerActions plan={plan} onShare={share} />
            ) : (
              <Line icon="people-outline">
                {plan.isOpen && plan.interestedCount > 0
                  ? t('plans.responses', { count: plan.interestedCount })
                  : t(plan.isOpen ? 'plans.openForResponses' : 'plans.closed')}
              </Line>
            )}
            <PlanResponses plan={plan} />
          </Card>

          <People title={t('plans.comingWith')} people={plan.withFriends} />
          <People title={t('plans.whoIsIn')} people={plan.participants} />
        </View>
      </ScrollView>
      {statusBar.shade}

      {/* My own plan has everything in its card; someone who was tagged answers that first. */}
      {mine || (plan.taggedMe && active) ? null : <PlanFooter plan={plan} />}

      {options && mine ? <OwnerMenu planId={plan.id} onClose={() => setOptions(false)} /> : null}
      {options && !mine ? (
        <Options
          plan={plan}
          onClose={() => setOptions(false)}
          onReport={() => {
            setOptions(false);
            setReporting(true);
          }}
        />
      ) : null}
      <ReportSheet
        visible={reporting}
        onClose={() => setReporting(false)}
        send={(reason) => reportPlan(plan.id, reason)}
      />
    </KeyboardAvoidingView>
  );
}

/** "Sara says you are coming": yes or no, before the name goes on the plan. */
function Tagged({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const answer = useAnswerTag(plan.id);
  const fail = { onError: sayError };
  return (
    <Card style={styles.tagged}>
      <AppText variant="bodyStrong">
        {t('plans.taggedYou', { person: plan.author.displayName })}
      </AppText>
      <AppText variant="caption" color="textSecondary">
        {t('plans.taggedHint')}
      </AppText>
      <View style={styles.answers}>
        <View style={styles.flex}>
          <Button
            label={t('friends.accept')}
            loading={answer.isPending}
            onPress={() => answer.mutate('accept', fail)}
          />
        </View>
        <View style={styles.flex}>
          <Button
            variant="secondary"
            label={t('friends.decline')}
            disabled={answer.isPending}
            onPress={() => answer.mutate('decline', fail)}
          />
        </View>
      </View>
    </Card>
  );
}

/** My own plan can only be taken back: what it says stays as people answered to it. */
function OwnerMenu({ planId, onClose }: { planId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  if (deleting) return <DeletePlan planId={planId} onDeleted={leavePage} onClose={onClose} />;
  return (
    <Dialog title={t('plans.options')} body={t('plans.optionsBody')} onClose={onClose}>
      <Button variant="dangerSoft" label={t('plans.delete')} onPress={() => setDeleting(true)} />
      <Button variant="secondary" label={t('common.cancel')} onPress={onClose} />
    </Dialog>
  );
}

/** What is done rarely with somebody else's plan: saving, reporting, leaving. */
function Options({
  plan,
  onClose,
  onReport,
}: {
  plan: Plan;
  onClose: () => void;
  onReport: () => void;
}) {
  const { t } = useTranslation();
  const leave = useLeavePlan();
  const saved = useSavedState('plan', plan.id);
  const save = useToggleSaved('plan', plan.id);
  const isSaved = saved.data?.saved ?? false;
  const active = plan.status === 'ACTIVE';
  const fail = { onError: sayError };

  return (
    <ActionSheet
      title={t('plans.options')}
      onClose={onClose}
      actions={[
        {
          icon: isSaved ? 'bookmark' : 'bookmark-outline',
          label: t(isSaved ? 'saved.saved' : 'saved.save'),
          disabled: !saved.data || save.isPending,
          onPress: () => save.mutate(!isSaved, fail),
        },
        plan.myStatus === 'joined' &&
          active && {
            icon: 'exit-outline',
            label: t('plans.leave'),
            disabled: leave.isPending,
            onPress: () => leave.mutate(plan.id, { ...fail, onSuccess: onClose }),
          },
        { icon: 'flag-outline', label: t('plans.report'), onPress: onReport },
      ]}
    />
  );
}

function CardButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={[styles.cardButton, { borderColor: colors.border }]}
    >
      <Ionicons name={icon} size={17} color={colors.text} />
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={[styles.flex, styles.fact]}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

function Line({ icon, children }: { icon: keyof typeof Ionicons.glyphMap; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <Ionicons name={icon} size={18} color={colors.warning} />
      <AppText style={styles.flex}>{children}</AppText>
    </View>
  );
}

function Divider() {
  const { colors } = useTheme();
  return <View style={[styles.divider, { backgroundColor: colors.border }]} />;
}

function People({ title, people }: { title: string; people: Plan['participants'] }) {
  if (people.length === 0) return null;
  return (
    <View>
      <AppText variant="heading">{title}</AppText>
      {people.map((person) => (
        <PersonRow key={person.id} user={person} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  scroll: { paddingBottom: 32 },
  picture: { aspectRatio: PICTURE_RATIO, overflow: 'hidden' },
  back: { position: 'absolute' },
  content: { gap: 18, paddingTop: 18 },
  card: { gap: 16 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: { flexDirection: 'row', gap: 12, paddingVertical: 12, paddingStart: 12 },
  fact: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1 },
  tagged: { gap: 10 },
  answers: { flexDirection: 'row', gap: 10 },
});
