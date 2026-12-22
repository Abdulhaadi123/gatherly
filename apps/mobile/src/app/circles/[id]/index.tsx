import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { UnderlineTabs } from '@/components/ui/UnderlineTabs';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { CATEGORY_ICON, categoryLabelKey } from '@/features/circles/categories';
import { JoinButton } from '@/features/circles/components';
import {
  type CircleDetail,
  useCircle,
  useCircleMembers,
  useLeaveCircle,
} from '@/features/circles/queries';
import { PersonRow } from '@/features/friends/components';
import { CirclePlans } from '@/features/plans/PlanLists';
import { SaveButton } from '@/features/saved/SaveButton';
import { useOpenChat } from '@/features/chat/queries';
import { CircleGallery } from '@/features/events/CircleGallery';
import { EventCard } from '@/features/events/EventCard';
import { useEvents } from '@/features/events/queries';
import { CirclePosts } from '@/features/posts/CirclePosts';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { i18n } from '@/i18n';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';

type Tab = 'main' | 'posts' | 'events' | 'voice' | 'about';
const TABS: Tab[] = ['main', 'posts', 'events', 'voice', 'about'];
const COVER_HEIGHT = 260;
/** White text stays readable on any cover. */
const ON_COVER = '#FFFFFF';

/** A circle: cover, how I stand with it, and its Main / Posts / Events / About tabs. */
export default function CircleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const circle = useCircle(id);
  const leave = useLeaveCircle();
  const [tab, setTab] = useState<Tab>('main');
  const [welcome, setWelcome] = useState(false);
  const openChat = useOpenChat();
  const data = circle.data;
  const round = layout.minTouchTarget + 4;

  if (!data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {circle.isError ? (
          <View style={styles.centerBody}>
            <AppText align="center">{t(errorKey(circle.error))}</AppText>
            <Button label={t('common.back')} variant="secondary" onPress={() => router.back()} />
          </View>
        ) : (
          <ActivityIndicator color={colors.primary} />
        )}
      </View>
    );
  }

  const isAdmin = data.myStatus === 'owner' || data.myStatus === 'admin';
  const isMember = data.myStatus === 'member' || isAdmin;

  function share() {
    void Share.share({ message: t('circles.shareMessage', { name: data!.name }) });
  }

  function menu() {
    Alert.alert(data!.name, undefined, [
      { text: t('circles.share'), onPress: share },
      ...(data!.myStatus === 'member' || data!.myStatus === 'admin'
        ? [
            {
              text: t('circles.leave'),
              style: 'destructive' as const,
              onPress: () =>
                Alert.alert(t('circles.leaveTitle', { name: data!.name }), t('circles.leaveBody'), [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('circles.leave'),
                    style: 'destructive',
                    onPress: () =>
                      leave.mutate(data!.id, { onError: (e) => Alert.alert(t(errorKey(e))) }),
                  },
                ]),
            },
          ]
        : []),
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        <View style={styles.hero}>
          <Image
            source={mediaSource(data.coverUrl)}
            style={{ height: COVER_HEIGHT + insets.top, backgroundColor: colors.surfaceMuted }}
            contentFit="cover"
          />
          {/* Darkens towards the bottom, so the name stays readable on any picture. */}
          <View style={[StyleSheet.absoluteFill, styles.shade]} />
          <View style={[styles.heroText, { paddingHorizontal: layout.screenPadding }]}>
            <AppText variant="display" accessibilityRole="header" style={styles.onCover}>
              {data.name}
            </AppText>
            <View style={styles.heroLine}>
              <Ionicons
                name={data.skill ? 'school' : (CATEGORY_ICON[data.category] ?? 'sparkles')}
                size={16}
                color={ON_COVER}
              />
              <AppText variant="bodyStrong" style={styles.onCover}>
                {data.skill ? data.skill.name : t(categoryLabelKey(data.category))}
              </AppText>
            </View>
            <View style={styles.heroLine}>
              <Ionicons name="people" size={16} color={ON_COVER} />
              <AppText variant="bodyStrong" style={styles.onCover}>
                {t('circles.memberCount', { count: data.memberCount })}
              </AppText>
            </View>
          </View>
          <View style={[styles.coverBar, { top: insets.top + 8 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace('/(tabs)/discover')
              }
              style={[
                styles.round,
                shadow.card,
                {
                  width: round,
                  height: round,
                  borderRadius: round / 2,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Ionicons
                name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
                size={24}
                color={colors.text}
              />
            </Pressable>
            {data.status === 'APPROVED' ? (
              <View style={styles.coverActions}>
                <SaveButton
                  kind="circle"
                  targetId={data.id}
                  style={[
                    shadow.card,
                    {
                      width: round,
                      height: round,
                      borderRadius: round / 2,
                      backgroundColor: colors.surface,
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('circles.more')}
                  onPress={menu}
                  style={[
                    styles.round,
                    shadow.card,
                    {
                      width: round,
                      height: round,
                      borderRadius: round / 2,
                      backgroundColor: colors.surface,
                    },
                  ]}
                >
                  <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>

        <View style={[styles.body, { paddingHorizontal: layout.screenPadding }]}>
          {data.status === 'PENDING' ? (
            <Notice tone="info" message={t('circles.pendingBanner')} />
          ) : null}
          {data.status === 'REJECTED' ? (
            <Notice
              tone="error"
              message={
                data.reviewNote
                  ? `${t('circles.rejectedBanner')} ${data.reviewNote}`
                  : t('circles.rejectedBanner')
              }
            />
          ) : null}

          <View style={styles.actions}>
            <JoinButton
              circle={data}
              compact={false}
              longLabel
              onJoined={() => setWelcome(true)}
              onPressJoined={menu}
            />
            {isMember && data.status === 'APPROVED' ? (
              <Button
                icon="chatbubbles-outline"
                variant="tonal"
                label={t('chat.circleChat')}
                loading={openChat.isPending}
                onPress={() => openChat.mutate({ kind: 'circle', refId: data.id })}
              />
            ) : null}
            {data.canInvite && data.status === 'APPROVED' ? (
              <Button
                label={t('circles.inviteConnections')}
                variant="secondary"
                onPress={() => router.push(`/circles/${data.id}/invite` as Href)}
              />
            ) : null}
          </View>

          {isAdmin && data.pendingRequests > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/circles/${data.id}/requests` as Href)}
              style={[
                styles.requests,
                { backgroundColor: colors.primarySoft, borderRadius: radius.md },
              ]}
            >
              <Ionicons name="person-add-outline" size={20} color={colors.primary} />
              <AppText variant="bodyStrong" color="primary" style={styles.flex}>
                {t('circles.pendingRequests', { count: data.pendingRequests })}
              </AppText>
              <Ionicons name="chevron-forward" size={18} color={colors.primary} />
            </Pressable>
          ) : null}

          <UnderlineTabs
            tabs={TABS}
            selected={tab}
            onSelect={setTab}
            label={(key) => t(`circles.tabs.${key}`)}
          />

          {tab === 'main' ? (
            <>
              <MainTab data={data} />
              {data.status === 'APPROVED' ? (
                <CirclePlans circleId={data.id} canPost={isMember} />
              ) : null}
            </>
          ) : null}
          {tab === 'about' ? <AboutTab id={data.id} live={data.status === 'APPROVED'} /> : null}
          {tab === 'posts' && data.status === 'APPROVED' ? (
            <CirclePosts circleId={data.id} canPost={isMember} />
          ) : null}
          {tab === 'events' ? <EventsTab circleId={data.id} canPost={isMember} /> : null}
          {tab === 'voice' || (tab === 'posts' && data.status !== 'APPROVED') ? (
            <View style={styles.soon}>
              <AppText variant="heading" align="center">
                {t(`circles.soon.${tab}.title` as const)}
              </AppText>
              <AppText color="textSecondary" align="center">
                {t(`circles.soon.${tab}.body`)}
              </AppText>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <WelcomeSheet
        visible={welcome && isMember}
        name={data.name}
        onClose={() => setWelcome(false)}
        onInvite={() => {
          setWelcome(false);
          router.push(`/circles/${data.id}/invite` as Href);
        }}
        onShare={share}
      />
    </View>
  );
}

function MainTab({ data }: { data: CircleDetail }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const since = new Date(data.createdAt).toLocaleDateString(i18n.language, {
    month: 'short',
    year: 'numeric',
  });
  const fact = (icon: keyof typeof Ionicons.glyphMap, text: string) => (
    <View style={[styles.fact, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <AppText variant="bodyStrong">{text}</AppText>
    </View>
  );
  const owner = data.runBy;

  return (
    <View style={styles.section}>
      <View style={styles.facts}>
        {fact('location', cityName(data.city))}
        {fact('leaf', t('circles.since', { date: since }))}
      </View>

      <View
        style={[styles.aboutCard, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}
      >
        <AppText variant="display" color="primary" style={styles.quote}>
          “
        </AppText>
        <AppText variant="bodyStrong" color="textSecondary">
          {t('circles.about')}
        </AppText>
        <AppText variant="title">{data.description}</AppText>
      </View>

      {owner ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('circles.runBy')} ${owner.displayName}`}
          onPress={() => router.push({ pathname: '/users/[id]', params: { id: owner.id } })}
          style={[
            styles.runBy,
            {
              borderColor: colors.border,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
            },
          ]}
        >
          <Avatar uri={owner.photoUrl} name={owner.displayName} size={48} />
          <View style={styles.flex}>
            <AppText variant="label" color="textSecondary">
              {t('circles.runBy')}
            </AppText>
            <AppText variant="bodyStrong">{owner.displayName}</AppText>
          </View>
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={20}
            color={colors.textSecondary}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The circle's events, what is coming and what has been. */
function EventsTab({ circleId, canPost }: { circleId: string; canPost: boolean }) {
  const { t } = useTranslation();
  const upcoming = useEvents({ circleId });
  const past = useEvents({ circleId, when: 'past' });
  const lists = { upcoming, past };

  return (
    <View style={styles.section}>
      {(['upcoming', 'past'] as const).map((when) => {
        const items = flattenPages(lists[when].data);
        return (
          <View key={when} style={styles.section}>
            <View style={styles.countRow}>
              <AppText variant="heading" style={styles.flex}>
                {t(`circles.events.${when}`)}
              </AppText>
              <AppText color="textSecondary">
                {items.length}
                {lists[when].hasNextPage ? '+' : ''}
              </AppText>
            </View>
            {items.length === 0 ? (
              <AppText color="textSecondary">{t(`circles.events.${when}Empty`)}</AppText>
            ) : null}
            {items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </View>
        );
      })}
      {canPost ? (
        <Button
          variant="secondary"
          label={t('events.makeInCircle')}
          onPress={() => router.push(`/events/new?circleId=${circleId}` as Href)}
        />
      ) : null}
    </View>
  );
}

function AboutTab({ id, live }: { id: string; live: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  // A circle that is still being reviewed has no public People list yet.
  const members = useCircleMembers(id, live);
  const items = flattenPages(members.data);
  const [showPeople, setShowPeople] = useState(false);
  const circle = useCircle(id);

  return (
    <View style={styles.section}>
      {circle.data ? (
        <>
          <AppText color="textSecondary">{cityName(circle.data.city)}</AppText>
          <AppText>{circle.data.description}</AppText>
        </>
      ) : null}
      {live ? <CircleGallery circleId={id} /> : null}
      <View style={styles.peopleButton}>
        <Button
          label={t('circles.people')}
          variant="secondary"
          compact
          onPress={() => setShowPeople((open) => !open)}
        />
      </View>
      {showPeople && members.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {(showPeople ? items : []).map((m) => (
        <PersonRow key={m.user.id} user={m.user}>
          {m.role !== 'MEMBER' ? (
            <AppText variant="label" color="primary">
              {t(m.role === 'OWNER' ? 'circles.owner' : 'circles.admin')}
            </AppText>
          ) : null}
        </PersonRow>
      ))}
      {members.hasNextPage ? (
        <Button
          variant="secondary"
          label={t('circles.showMorePeople')}
          loading={members.isFetchingNextPage}
          onPress={() => void members.fetchNextPage()}
        />
      ) : null}

      <AppText variant="heading" style={styles.heading}>
        {t('circles.photos')}
      </AppText>
      <AppText color="textSecondary">{t('circles.photosEmpty')}</AppText>
    </View>
  );
}

/** Shown right after joining: invite friends or share the circle. */
function WelcomeSheet({
  visible,
  name,
  onClose,
  onInvite,
  onShare,
}: {
  visible: boolean;
  name: string;
  onClose: () => void;
  onInvite: () => void;
  onShare: () => void;
}) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View style={styles.sheetWrap} pointerEvents="box-none">
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <AppText variant="title" align="center">
            {t('circles.welcomeTitle')}
          </AppText>
          <AppText color="textSecondary" align="center">
            {t('circles.welcomeBody', { name })}
          </AppText>
          <Button label={t('circles.inviteConnections')} onPress={onInvite} />
          <Button label={t('circles.shareOutside')} variant="secondary" onPress={onShare} />
          <Button label={t('common.done')} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  centerBody: { gap: 16, alignItems: 'center' },
  coverBar: {
    position: 'absolute',
    start: 16,
    end: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  coverActions: { flexDirection: 'row', gap: 10 },
  round: { alignItems: 'center', justifyContent: 'center' },
  body: { paddingTop: 18, gap: 14 },
  hero: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  shade: {
    experimental_backgroundImage:
      'linear-gradient(to bottom, rgba(0,0,0,0) 30%, rgba(0,0,0,0.72) 100%)',
  },
  quote: { fontSize: 56, lineHeight: 60 },
  heroText: { position: 'absolute', start: 0, end: 0, bottom: 16, gap: 4 },
  heroLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onCover: { color: ON_COVER },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 999,
  },
  aboutCard: { padding: 20, gap: 6 },
  runBy: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  peopleButton: { alignItems: 'flex-start' },
  actions: { gap: 10 },
  requests: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  section: { gap: 10 },
  heading: { marginTop: 10 },
  soon: { gap: 8, paddingTop: 24, paddingHorizontal: 12 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: 16, paddingTop: 22, gap: 12 },
});
