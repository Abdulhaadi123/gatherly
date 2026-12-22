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
import { parseDay, swipeChoice, type SwipeChoice } from './logic';
import { openPlan, planIcon, useWhat } from './PlanCard';
import type { Plan } from './queries';

/** How far the card flies when it leaves, comfortably past any phone's edge. */
const OFF_SCREEN = 600;
/** White text stays readable on any cover. */
const ON_COVER = '#FFFFFF';
/** What the screen spends around the card: the header, the tabs, the buttons and the tab bar. */
const AROUND_CARD = 410;

interface PlanDeckProps {
  /** The waiting plans, the one on top first. */
  plans: Plan[];
  onChoose: (plan: Plan, choice: SwipeChoice) => void;
}

/** One plan at a time: swipe (or press) to ask to join or to pass, tap for the details. */
export function PlanDeck({ plans, onChoose }: PlanDeckProps) {
  const top = plans[0];
  if (!top) return null;
  // A fresh card for each plan, so the next one does not inherit the last one's position.
  return <SwipeCard key={top.id} plan={top} onChoose={(choice) => onChoose(top, choice)} />;
}

function SwipeCard({ plan, onChoose }: { plan: Plan; onChoose: (choice: SwipeChoice) => void }) {
  const { colors, radius, shadow, layout } = useTheme();
  const { t, i18n } = useTranslation();
  const what = useWhat();
  const [x] = useState(() => new Animated.Value(0));
  const [leaving, setLeaving] = useState(false);
  const screen = useWindowDimensions().height;
  const insets = useSafeAreaInsets();
  // As tall as the phone allows while the buttons under it stay clear of the floating button.
  const height = Math.min(420, Math.max(280, screen - insets.top - insets.bottom - AROUND_CARD));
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
  const onCover = plan.coverUrl !== null;
  const ink = onCover ? { color: ON_COVER } : null;
  const day = plan.day
    ? parseDay(plan.day).toLocaleDateString(i18n.language, {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      })
    : t('plans.anyDay');
  const chip = (icon: keyof typeof Ionicons.glyphMap, text: string) => (
    <View style={[styles.chip, { backgroundColor: colors.surface, borderRadius: radius.pill }]}>
      <Ionicons name={icon} size={15} color={colors.primary} />
      <AppText variant="caption" numberOfLines={1} style={styles.shrink}>
        {text}
      </AppText>
    </View>
  );

  return (
    <View style={styles.deck}>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }, { rotate }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${what(plan)}. ${plan.title}. ${plan.author.displayName}`}
          accessibilityHint={t('plans.deck.details')}
          onPress={() => openPlan(plan.id)}
          style={[
            styles.card,
            shadow.card,
            { height, backgroundColor: colors.primarySoft, borderRadius: radius.lg },
          ]}
        >
          {plan.coverUrl ? (
            <>
              <Image
                source={mediaSource(plan.coverUrl)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                blurRadius={6}
                recyclingKey={plan.id}
              />
              <View style={[StyleSheet.absoluteFill, styles.veil]} />
            </>
          ) : (
            <Ionicons
              name={planIcon(plan)}
              size={150}
              color={colors.primary}
              style={styles.watermark}
            />
          )}

          <View style={[styles.badge, { backgroundColor: colors.surface }]}>
            <AppText variant="label" color="primary">
              {t(plan.kind === 'SKILL_EXCHANGE' ? 'plans.skillExchange' : 'plans.deck.badge')}
            </AppText>
          </View>

          <View style={styles.body}>
            <View style={styles.author}>
              <View style={[styles.ring, { backgroundColor: colors.surface }]}>
                <Avatar uri={plan.author.photoUrl} name={plan.author.displayName} size={40} />
              </View>
              <AppText variant="bodyStrong" numberOfLines={1} style={[styles.shrink, ink]}>
                {plan.author.displayName}
              </AppText>
            </View>
            <AppText variant="bodyStrong" color="primary" style={ink}>
              {day} · {what(plan)}
            </AppText>
            <AppText variant="title" numberOfLines={3} style={ink}>
              {plan.title}
            </AppText>
            <View style={styles.chips}>
              {chip('location-outline', plan.area ?? cityName(plan.city))}
              {plan.interestedCount > 0
                ? chip(
                    'people-outline',
                    t('plans.deck.interested', { count: plan.interestedCount }),
                  )
                : null}
            </View>
          </View>
        </Pressable>
      </Animated.View>

      <View style={styles.hints}>
        <Pressable
          accessibilityRole="button"
          onPress={() => leave('skip')}
          style={[styles.choice, { minHeight: layout.minTouchTarget, borderColor: colors.border }]}
        >
          <Ionicons
            name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
            size={16}
            color={colors.textSecondary}
          />
          <AppText variant="bodyStrong" color="textSecondary">
            {t('plans.deck.skip')}
          </AppText>
        </Pressable>
        <AppText variant="caption" color="textSecondary" align="center" style={styles.flex}>
          {t('plans.deck.details')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => leave('join')}
          style={[
            styles.choice,
            {
              minHeight: layout.minTouchTarget,
              borderColor: colors.primary,
              backgroundColor: colors.primary,
            },
          ]}
        >
          <AppText variant="bodyStrong" color="textOnPrimary">
            {t('plans.deck.join')}
          </AppText>
          <Ionicons
            name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
            size={16}
            color={colors.textOnPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  deck: { gap: 14 },
  card: { overflow: 'hidden', padding: 18, justifyContent: 'space-between' },
  veil: { backgroundColor: 'rgba(0,0,0,0.42)' },
  watermark: { position: 'absolute', end: -16, top: 56, opacity: 0.12 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  body: { gap: 10 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ring: { padding: 2, borderRadius: 999 },
  shrink: { flexShrink: 1 },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  hints: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderRadius: 999,
  },
});
