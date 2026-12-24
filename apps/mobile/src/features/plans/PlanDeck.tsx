import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Animated,
  I18nManager,
  PanResponder,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { swipeChoice, type SwipeChoice } from './logic';
import { openPlan, planIcon, useWhat } from './PlanCard';
import type { Plan } from './queries';
import { usePlanDay } from './use-plan-day';

/** How far the card flies when it leaves, comfortably past any phone's edge. */
const OFF_SCREEN = 600;
/** White text stays readable on any cover. */
const ON_COVER = '#FFFFFF';
/** What the screen spends around the card: the header, the tabs, the create button and the bar. */
const AROUND_CARD = 300;

interface PlanDeckProps {
  /** The waiting plans, the one on top first. */
  plans: Plan[];
  onChoose: (plan: Plan, choice: SwipeChoice) => void;
}

/** One plan at a time: swipe to ask to join or to pass, tap for the details. */
export function PlanDeck({ plans, onChoose }: PlanDeckProps) {
  const top = plans[0];
  if (!top) return null;
  // A fresh card for each plan, so the next one does not inherit the last one's position.
  return <SwipeCard key={top.id} plan={top} onChoose={(choice) => onChoose(top, choice)} />;
}

function SwipeCard({ plan, onChoose }: { plan: Plan; onChoose: (choice: SwipeChoice) => void }) {
  const { colors, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const what = useWhat();
  const [x] = useState(() => new Animated.Value(0));
  const [leaving, setLeaving] = useState(false);
  const screen = useWindowDimensions().height;
  const insets = useSafeAreaInsets();
  // As tall as the phone allows while it stays clear of the floating button.
  const height = Math.min(500, Math.max(300, screen - insets.top - insets.bottom - AROUND_CARD));
  // In a right-to-left language the whole screen is mirrored, and so is the gesture.
  const side = I18nManager.isRTL ? -1 : 1;

  function leave(choice: SwipeChoice) {
    if (leaving) return;
    setLeaving(true);
    Animated.timing(x, {
      toValue: (choice === 'join' ? OFF_SCREEN : -OFF_SCREEN) * side,
      duration: 220,
      useNativeDriver: true,
    }).start(() => onChoose(choice));
  }

  const settle = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();

  const pan = PanResponder.create({
    // Only a clearly sideways drag is ours; up and down still scrolls the page.
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_e, g) => x.setValue(g.dx),
    onPanResponderRelease: (_e, g) => {
      const choice = swipeChoice(g.dx * side, g.vx * side);
      if (choice) leave(choice);
      else settle();
    },
    onPanResponderTerminate: settle,
    onPanResponderTerminationRequest: () => false,
  });

  const rotate = x.interpolate({
    inputRange: [-OFF_SCREEN, 0, OFF_SCREEN],
    outputRange: ['-14deg', '0deg', '14deg'],
  });
  // Without a picture of its own a plan is about the person behind it: their photo, blurred until
  // only its colours are left, under a pale veil that keeps the usual text colours readable.
  const cover = plan.coverUrl ?? plan.author.photoUrl;
  const onCover = plan.coverUrl !== null;
  const ink = onCover ? { color: ON_COVER } : null;
  const day = usePlanDay('full')(plan.day);
  const chip = (icon: keyof typeof Ionicons.glyphMap, text: string, accent = false) => (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: accent ? colors.primarySoft : colors.surface,
          borderRadius: radius.pill,
        },
      ]}
    >
      <Ionicons name={icon} size={15} color={accent ? colors.primary : colors.text} />
      <AppText
        variant="caption"
        color={accent ? 'primary' : 'text'}
        numberOfLines={1}
        style={styles.shrink}
      >
        {text}
      </AppText>
    </View>
  );

  return (
    <Animated.View
      {...pan.panHandlers}
      style={[styles.deck, { transform: [{ translateX: x }, { rotate }] }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${what(plan)}. ${plan.title}. ${plan.author.displayName}`}
        accessibilityHint={t('plans.deck.details')}
        // Swiping has no screen-reader gesture, so both answers are offered as actions too.
        accessibilityActions={[
          { name: 'join', label: t('plans.deck.join') },
          { name: 'skip', label: t('plans.deck.skip') },
        ]}
        onAccessibilityAction={(e) => leave(e.nativeEvent.actionName === 'join' ? 'join' : 'skip')}
        onPress={() => openPlan(plan.id)}
        style={[
          styles.card,
          shadow.card,
          { height, backgroundColor: colors.primarySoft, borderRadius: radius.lg },
        ]}
      >
        {cover ? (
          <>
            <Image
              source={mediaSource(cover)}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              blurRadius={onCover ? 6 : 24}
              recyclingKey={plan.id}
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: onCover ? 'rgba(0,0,0,0.42)' : `${colors.background}A6` },
              ]}
            />
          </>
        ) : (
          <Ionicons
            name={planIcon(plan)}
            size={150}
            color={colors.primary}
            style={styles.watermark}
          />
        )}

        <View style={styles.top}>
          <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
            <Ionicons
              name={plan.friendsOnly ? 'lock-closed-outline' : 'lock-open-outline'}
              size={14}
              color={colors.primary}
            />
            <AppText variant="label" color="primary">
              {t(plan.kind === 'SKILL_EXCHANGE' ? 'plans.skillExchange' : 'plans.deck.badge')}
            </AppText>
          </View>
          <View style={styles.author}>
            <View style={[styles.ring, { backgroundColor: colors.surface }]}>
              <Avatar uri={plan.author.photoUrl} name={plan.author.displayName} size={32} />
            </View>
            <AppText variant="bodyStrong" numberOfLines={1} style={[styles.shrink, ink]}>
              {plan.author.displayName}
            </AppText>
          </View>
        </View>

        <View style={styles.body}>
          <AppText variant="bodyStrong" color="warning" style={ink}>
            {day} · {what(plan)}
          </AppText>
          <AppText variant="title" numberOfLines={3} style={ink}>
            {plan.title}
          </AppText>
          <AppText color="textSecondary" style={ink}>
            {t('plans.deck.see')}
          </AppText>
          <View style={styles.chips}>
            {chip('location-outline', plan.area ?? cityName(plan.city))}
            {chip(
              'flash-outline',
              plan.interestedCount > 0
                ? t('plans.deck.interested', { count: plan.interestedCount })
                : t('plans.deck.first'),
              true,
            )}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  deck: { marginTop: 16 },
  card: { overflow: 'hidden', padding: 18 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  watermark: { position: 'absolute', end: -16, top: 56, opacity: 0.12 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  body: { flex: 1, justifyContent: 'center', gap: 10 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  ring: { padding: 2, borderRadius: 999 },
  shrink: { flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
});
