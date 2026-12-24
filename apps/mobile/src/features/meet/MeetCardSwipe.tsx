import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useState } from 'react';
import { Animated, I18nManager, PanResponder, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import { prefs, usePrefs } from '@/lib/prefs';
import { swipeDirection } from '@/lib/swipe';
import { MeetProfile } from './MeetProfile';
import type { MeetPerson } from './queries';

/** How far the card flies when it leaves, comfortably past any phone's edge. */
const OFF_SCREEN = 600;

export type MeetAnswer = 'like' | 'pass';

interface SwipeCardProps {
  person: MeetPerson;
  height: number;
  onAnswer: (answer: MeetAnswer) => void;
  /** At the end of the profile. */
  footer?: ReactNode;
}

/** Swipe right to connect, left to pass. Give it the person's id as its `key`. */
export function MeetCardSwipe({ person, height, onAnswer, footer }: SwipeCardProps) {
  const { t } = useTranslation();
  const { meetHintSeen } = usePrefs();
  const { fontFamily } = useTheme();
  const [x] = useState(() => new Animated.Value(0));
  const [leaving, setLeaving] = useState(false);
  // In a right-to-left language the whole screen is mirrored, and so is the gesture.
  const side = I18nManager.isRTL ? -1 : 1;

  function leave(answer: MeetAnswer) {
    if (leaving) return;
    setLeaving(true);
    if (!meetHintSeen) void prefs.set({ meetHintSeen: true });
    Animated.timing(x, {
      toValue: (answer === 'like' ? OFF_SCREEN : -OFF_SCREEN) * side,
      duration: 220,
      useNativeDriver: true,
    }).start(() => onAnswer(answer));
  }

  const settle = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();

  const pan = PanResponder.create({
    // A clearly sideways drag is ours, even over the scrolling profile; up and down scrolls it.
    onMoveShouldSetPanResponderCapture: (_e, g) =>
      Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_e, g) => x.setValue(g.dx),
    onPanResponderRelease: (_e, g) => {
      const direction = swipeDirection(g.dx * side, g.vx * side);
      if (direction) leave(direction === 1 ? 'like' : 'pass');
      else settle();
    },
    onPanResponderTerminate: settle,
    onPanResponderTerminationRequest: () => false,
  });

  const rotate = x.interpolate({
    inputRange: [-OFF_SCREEN, 0, OFF_SCREEN],
    outputRange: ['-12deg', '0deg', '12deg'],
  });

  return (
    <Animated.View
      {...pan.panHandlers}
      // Swiping has no screen-reader gesture, so both answers are offered as actions too.
      accessibilityActions={[
        { name: 'like', label: t('meet.card.connect') },
        { name: 'pass', label: t('meet.card.pass') },
      ]}
      onAccessibilityAction={(e) => leave(e.nativeEvent.actionName === 'like' ? 'like' : 'pass')}
      style={{ transform: [{ translateX: x }, { rotate }] }}
    >
      <MeetProfile
        person={person}
        height={height}
        footer={footer}
        overlay={
          meetHintSeen ? null : (
            <View style={styles.hintSlot} pointerEvents="none">
              <View style={styles.hint}>
                <AppText
                  variant="caption"
                  style={[styles.hintInk, { fontFamily: fontFamily.bold }]}
                >
                  {t('meet.card.swipeHint')}
                </AppText>
                <Ionicons
                  name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
                  size={16}
                  color="#FFFFFF"
                />
              </View>
            </View>
          )
        }
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hintSlot: { position: 'absolute', top: '38%', start: 0, end: 0, alignItems: 'center' },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  hintInk: { color: '#FFFFFF', fontSize: 12 },
});
