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
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { categoryLabelKey } from '@/features/circles/categories';
import { CategoryBadge, JoinButton } from '@/features/circles/components';
import {
  type CircleDetail,
  useCircle,
  useCircleMembers,
  useLeaveCircle,
} from '@/features/circles/queries';
import { PersonRow } from '@/features/friends/components';
import { CirclePlans } from '@/features/plans/PlanLists';
import { SaveButton } from '@/features/saved/SaveButton';
import { CirclePosts } from '@/features/posts/CirclePosts';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { i18n } from '@/i18n';
import { useTheme } from '@/theme/theme';

type Tab = 'main' | 'posts' | 'events' | 'about';
const TABS: Tab[] = ['main', 'posts', 'events', 'about'];
const COVER_HEIGHT = 230;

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
        <View>
          <Image
            source={{ uri: data.coverUrl }}
            style={{ height: COVER_HEIGHT + insets.top, backgroundColor: colors.surfaceMuted }}
            contentFit="cover"
          />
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
                name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
                size={22}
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
          <View style={styles.titleRow}>
            <CategoryBadge category={data.category} size={44} />
            <View style={styles.flex}>
              <AppText variant="title" accessibilityRole="header">
                {data.name}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {t('circles.membersCity', { count: data.memberCount, city: cityName(data.city) })}
              </AppText>
            </View>
          </View>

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
              onJoined={() => setWelcome(true)}
              onPressJoined={menu}
            />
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

          <View style={styles.tabs}>
            {TABS.map((key) => (
              <Chip
                key={key}
                label={t(`circles.tabs.${key}`)}
                selected={tab === key}
                onPress={() => setTab(key)}
              />
            ))}
          </View>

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
          {tab === 'events' || (tab === 'posts' && data.status !== 'APPROVED') ? (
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
  const since = new Date(data.createdAt).toLocaleDateString(i18n.language, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={styles.section}>
      <InfoRow icon="location-outline" text={cityName(data.city)} />
      <InfoRow icon="calendar-outline" text={t('circles.since', { date: since })} />
      <InfoRow icon="pricetag-outline" text={t(categoryLabelKey(data.category))} />
      {data.skill ? <InfoRow icon="bulb-outline" text={data.skill.name} /> : null}

      <AppText variant="heading" style={styles.heading}>
        {t('circles.about')}
      </AppText>
      <AppText color="textSecondary">{data.description}</AppText>

      {data.runBy ? (
        <>
          <AppText variant="heading" style={styles.heading}>
            {t('circles.runBy')}
          </AppText>
          <PersonRow user={data.runBy} />
        </>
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

  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('circles.people')}</AppText>
      {members.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {items.map((m) => (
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

function InfoRow({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={20} color={colors.textSecondary} />
      <AppText style={styles.flex}>{text}</AppText>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { gap: 10 },
  requests: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  section: { gap: 10 },
  heading: { marginTop: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  soon: { gap: 8, paddingTop: 24, paddingHorizontal: 12 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: 16, paddingTop: 22, gap: 12 },
});
