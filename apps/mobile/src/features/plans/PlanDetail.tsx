import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { errorKey } from '@/features/auth/errors';
import { useOpenChat } from '@/features/chat/queries';
import { PersonRow } from '@/features/friends/components';
import { REPORT_REASONS, type ReportReason } from '@/features/friends/queries';
import { SaveButton } from '@/features/saved/SaveButton';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { parseDay } from './logic';
import { planIcon, useWhat } from './PlanCard';
import {
  type PlanDetail as Plan,
  reportPlan,
  useAnswerTag,
  useCancelPlan,
  useJoinPlan,
  useLeavePlan,
  usePlan,
} from './queries';

/** A plan's own page: what, when, who, and the one thing this person can do about it. */
export function PlanDetail({ planId }: { planId: string }) {
  const { colors, layout, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const query = usePlan(planId);
  const what = useWhat();
  const [reporting, setReporting] = useState(false);
  const plan = query.data;

  const leavePage = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  if (!plan) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ScreenHeader title={t('plans.title')} />
        {query.isError ? (
          <View style={styles.center}>
            <AppText align="center">{t(errorKey(query.error))}</AppText>
            <Button label={t('common.back')} variant="secondary" onPress={leavePage} />
          </View>
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.center} />
        )}
      </View>
    );
  }

  async function report(reason: ReportReason) {
    try {
      await reportPlan(planId, reason);
      Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody'));
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  const when = plan.day
    ? parseDay(plan.day).toLocaleDateString(i18n.language, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : t('plans.anyDay');

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t(plan.kind === 'SKILL_EXCHANGE' ? 'plans.skillExchange' : 'plans.title')}
        right={
          plan.myStatus === 'author' ? undefined : (
            <View style={styles.headerActions}>
              <SaveButton kind="plan" targetId={plan.id} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('posts.report')}
                onPress={() => setReporting(true)}
                hitSlop={10}
                style={styles.headerIcon}
              >
                <Ionicons name="flag-outline" size={22} color={colors.text} />
              </Pressable>
            </View>
          )
        }
      />
      <ScrollView
        // Being let in (or not) happens from the other person's phone.
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {plan.coverUrl ? (
          <ZoomableImage uri={plan.coverUrl} />
        ) : (
          <View
            style={[
              styles.banner,
              { borderRadius: radius.lg, backgroundColor: colors.primarySoft },
            ]}
          >
            <Ionicons name={planIcon(plan)} size={56} color={colors.primary} />
          </View>
        )}

        <AppText variant="label" color="primary">
          {what(plan)}
        </AppText>
        <AppText variant="title" accessibilityRole="header">
          {plan.title}
        </AppText>

        <View style={styles.facts}>
          <Fact icon="calendar-outline" text={when} />
          <Fact icon="location-outline" text={plan.area ?? cityName(plan.city)} />
          {plan.circle ? <Fact icon="albums-outline" text={plan.circle.name} /> : null}
          {plan.friendsOnly ? <Fact icon="heart-outline" text={t('plans.friendsOnly')} /> : null}
          {plan.firstTimersWelcome ? (
            <Fact icon="happy-outline" text={t('plans.firstTimers')} />
          ) : null}
          {plan.friendsCount > 0 ? (
            <Fact
              icon="person-add-outline"
              text={t('plans.bringing', { count: plan.friendsCount })}
            />
          ) : null}
          <Fact icon="people-outline" text={t('plans.joinedCount', { count: plan.joinedCount })} />
        </View>
        {plan.area ? (
          <AppText variant="caption" color="textSecondary">
            {t('plans.exactPlace')}
          </AppText>
        ) : null}

        <Actions plan={plan} onCancelled={leavePage} />

        <AppText variant="heading" style={styles.heading}>
          {t('plans.madeBy')}
        </AppText>
        <PersonRow user={plan.author} />

        {plan.withFriends.length > 0 ? (
          <>
            <AppText variant="heading" style={styles.heading}>
              {t('plans.comingWith')}
            </AppText>
            {plan.withFriends.map((person) => (
              <PersonRow key={person.id} user={person} />
            ))}
          </>
        ) : null}

        {plan.participants.length > 0 ? (
          <>
            <AppText variant="heading" style={styles.heading}>
              {t('plans.whoIsIn')}
            </AppText>
            {plan.participants.map((person) => (
              <PersonRow key={person.id} user={person} />
            ))}
          </>
        ) : null}
      </ScrollView>

      <ChoiceSheet
        visible={reporting}
        title={t('posts.reportTitle')}
        options={REPORT_REASONS.filter((r) => r !== 'fake_profile').map((r) => ({
          id: r,
          label: t(`users.reasons.${r}`),
        }))}
        selected={[]}
        onChange={([reason]) => reason && void report(reason as ReportReason)}
        onClose={() => setReporting(false)}
      />
    </View>
  );
}

function Actions({ plan, onCancelled }: { plan: Plan; onCancelled: () => void }) {
  const { t } = useTranslation();
  const join = useJoinPlan();
  const leave = useLeavePlan();
  const cancel = useCancelPlan();
  const openChat = useOpenChat();
  const answer = useAnswerTag(plan.id);
  const fail = { onError: (e: unknown) => Alert.alert(t(errorKey(e))) };

  if (plan.status !== 'ACTIVE')
    return (
      <AppText color="textSecondary">
        {t(plan.status === 'CANCELLED' ? 'plans.cancelled' : 'plans.over')}
      </AppText>
    );

  return (
    <View style={styles.actions}>
      {plan.taggedMe ? (
        <Card style={styles.tagged}>
          <AppText variant="bodyStrong">
            {t('plans.taggedYou', { person: plan.author.displayName })}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {t('plans.taggedHint')}
          </AppText>
          <View style={styles.row}>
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
      ) : null}

      {plan.myStatus === 'author' ? (
        <>
          {plan.pendingRequests > 0 ? (
            <Button
              label={t('plans.seeRequests', { count: plan.pendingRequests })}
              onPress={() => router.push(`/plans/${plan.id}/requests` as Href)}
            />
          ) : null}
          <Button
            variant="secondary"
            label={t('plans.cancel')}
            loading={cancel.isPending}
            onPress={() =>
              Alert.alert(t('plans.cancelTitle'), t('plans.cancelBody'), [
                { text: t('plans.keep'), style: 'cancel' },
                {
                  text: t('plans.cancel'),
                  style: 'destructive',
                  onPress: () => cancel.mutate(plan.id, { ...fail, onSuccess: onCancelled }),
                },
              ])
            }
          />
        </>
      ) : null}

      {plan.myStatus === 'author' || plan.myStatus === 'joined' ? (
        <Button
          icon="chatbubbles-outline"
          variant="tonal"
          label={t('chat.planChat')}
          loading={openChat.isPending}
          onPress={() => openChat.mutate({ kind: 'plan', refId: plan.id })}
        />
      ) : null}

      {plan.myStatus === 'none' ? (
        <Button
          label={t('plans.askToJoin')}
          loading={join.isPending}
          onPress={() => join.mutate(plan.id, fail)}
        />
      ) : null}
      {plan.myStatus === 'requested' ? (
        <Button
          variant="secondary"
          label={t('plans.requestSent')}
          accessibilityHint={t('circles.requestedHint')}
          loading={leave.isPending}
          onPress={() => leave.mutate(plan.id, fail)}
        />
      ) : null}
      {plan.myStatus === 'joined' ? (
        <>
          <AppText variant="bodyStrong" color="success" align="center">
            {t('plans.youAreIn')}
          </AppText>
          <Button
            variant="secondary"
            label={t('plans.leave')}
            loading={leave.isPending}
            onPress={() => leave.mutate(plan.id, fail)}
          />
        </>
      ) : null}
      {plan.myStatus === 'declined' ? (
        <AppText color="textSecondary" align="center">
          {t('plans.declined')}
        </AppText>
      ) : null}

      <Button
        variant="secondary"
        label={t('posts.share')}
        onPress={() =>
          void Share.share({ message: t('plans.shareMessage', { title: plan.title }) })
        }
      />
    </View>
  );
}

function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={20} color={colors.textSecondary} />
      <AppText style={styles.flex}>{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  headerActions: { flexDirection: 'row' },
  headerIcon: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 12 },
  banner: { height: 160, alignItems: 'center', justifyContent: 'center' },
  facts: { gap: 10 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { marginTop: 10 },
  actions: { gap: 10, marginTop: 4 },
  tagged: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
});
