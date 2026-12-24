import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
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
import { Fab } from '@/components/ui/Fab';
import { Notice } from '@/components/ui/Notice';
import { UnderlineTabs } from '@/components/ui/UnderlineTabs';
import { errorKey } from '@/features/auth/errors';
import { useOpenChat } from '@/features/chat/queries';
import { JoinButton } from '@/features/circles/components';
import { CircleAbout } from '@/features/circles/page/CircleAbout';
import { CircleEvents } from '@/features/circles/page/CircleEvents';
import { CircleBar, CircleCover } from '@/features/circles/page/CircleHeader';
import { CircleMenu } from '@/features/circles/page/CircleMenu';
import { LoungeMain } from '@/features/circles/page/LoungeMain';
import { WelcomeSheet } from '@/features/circles/page/WelcomeSheet';
import { useCircle } from '@/features/circles/queries';
import { CirclePosts } from '@/features/posts/CirclePosts';
import { VoiceRoomTab } from '@/features/voice/VoiceRoomTab';
import { useTheme } from '@/theme/theme';

const TABS = ['posts', 'events', 'voice', 'about'] as const;
/** The Lounge opens on a page of its own. */
const LOUNGE_TABS = ['main', ...TABS] as const;
type Tab = (typeof LOUNGE_TABS)[number];

/** A circle: its noticeboard, events, voice room, and what it is about. */
export default function CircleScreen() {
  const { id, tab: opened } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const circle = useCircle(id);
  const [chosen, setTab] = useState<Tab | null>(
    opened && LOUNGE_TABS.includes(opened) ? opened : null,
  );
  const [open, setOpen] = useState<'menu' | 'welcome' | null>(null);
  const [writing, setWriting] = useState(false);
  const chat = useOpenChat();
  const data = circle.data;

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
  const live = data.status === 'APPROVED';
  const lounge = data.isLounge;
  // Members come for the posts; anyone else first wants to know what this is.
  const tab = chosen ?? (lounge ? 'main' : isMember && live ? 'posts' : 'about');
  const share = () => void Share.share({ message: t('circles.shareMessage', { name: data.name }) });
  const invite = () => router.push(`/circles/${data.id}/invite` as Href);

  const bottom = insets.bottom + 96;

  const above = (
    <View style={styles.above}>
      {data.status === 'PENDING' ? (
        <Notice tone="info" message={t('circles.pendingBanner')} />
      ) : null}
      {data.status === 'REJECTED' ? (
        <Notice
          tone="error"
          message={[t('circles.rejectedBanner'), data.reviewNote].filter(Boolean).join(' ')}
        />
      ) : null}

      {isMember ? null : (
        <JoinButton
          circle={data}
          compact={false}
          longLabel
          onJoined={() => {
            if (!lounge) setTab('posts');
            setOpen('welcome');
          }}
        />
      )}
      {lounge && isMember ? (
        <Button
          variant="deep"
          boxy
          icon="chatbubbles-outline"
          label={t('circles.chat')}
          loading={chat.isPending}
          onPress={() => chat.mutate({ kind: 'circle', refId: data.id })}
        />
      ) : null}
      {(tab === 'about' || lounge) && data.canInvite && live ? (
        <Button icon="person-add" label={t('circles.inviteConnections')} onPress={invite} />
      ) : null}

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
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={18}
            color={colors.primary}
          />
        </Pressable>
      ) : null}

      <UnderlineTabs
        tabs={!live ? (['about'] as const) : lounge ? LOUNGE_TABS : TABS}
        selected={tab}
        onSelect={setTab}
        label={(key) => t(`circles.tabs.${key}`)}
      />
      {lounge && tab === 'posts' && isMember && !writing ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setWriting(true)}
          style={[styles.write, { minHeight: layout.minTouchTarget }]}
        >
          <Ionicons name="create-outline" size={22} color={colors.primary} />
          <AppText variant="bodyStrong" color="primary">
            {t('circles.writePost')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <CircleBar circle={data} named={tab === 'posts' && !lounge} onMenu={() => setOpen('menu')} />
      {tab === 'posts' ? (
        <CirclePosts
          circleId={data.id}
          header={
            lounge ? (
              <View>
                <View style={{ marginHorizontal: -layout.screenPadding }}>
                  <CircleCover circle={data} />
                </View>
                {above}
              </View>
            ) : (
              above
            )
          }
          onPlan={
            lounge && isMember
              ? () => router.push(`/plans/new?circleId=${data.id}` as Href)
              : undefined
          }
          bottom={bottom}
          writing={writing}
          onWritten={() => setWriting(false)}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: bottom }}
        >
          <CircleCover circle={data} />
          <View style={[styles.body, { paddingHorizontal: layout.screenPadding }]}>
            {above}
            {tab === 'main' ? <LoungeMain circle={data} /> : null}
            {tab === 'about' ? <CircleAbout circle={data} isMember={isMember} /> : null}
            {tab === 'events' ? <CircleEvents circleId={data.id} canPost={isMember} /> : null}
            {tab === 'voice' ? (
              <VoiceRoomTab circleId={data.id} circleName={data.name} isMember={isMember} />
            ) : null}
          </View>
        </ScrollView>
      )}

      {tab === 'posts' && isMember && live && !lounge && !writing ? (
        <Fab
          label={t('posts.compose.title')}
          bottom={insets.bottom + 24}
          onPress={() => setWriting(true)}
        />
      ) : null}
      {open === 'menu' ? (
        <CircleMenu circle={data} onShare={share} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'welcome' && isMember ? (
        <WelcomeSheet
          name={data.name}
          onClose={() => setOpen(null)}
          onInvite={() => {
            setOpen(null);
            invite();
          }}
          onShare={share}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  centerBody: { gap: 16, alignItems: 'center' },
  above: { paddingTop: 18, gap: 14 },
  write: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start' },
  body: { gap: 14 },
  requests: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
});
