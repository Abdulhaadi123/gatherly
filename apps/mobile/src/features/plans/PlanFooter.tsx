import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useOpenChat } from '@/features/chat/queries';
import { firstName } from '@/features/home/greeting';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type PlanDetail, useJoinPlan, useLeavePlan } from './queries';

/** Stays at the bottom of somebody else's plan: where this person stands, and the one thing they can do about it. */
export function PlanFooter({ plan }: { plan: PlanDetail }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const join = useJoinPlan();
  const leave = useLeavePlan();
  const openChat = useOpenChat();
  const fail = { onError: sayError };

  const chat = (
    <Button
      compact
      icon="chatbubbles-outline"
      label={t('chat.planChat')}
      loading={openChat.isPending}
      onPress={() => openChat.mutate({ kind: 'plan', refId: plan.id })}
    />
  );
  const hostDecides = t('plans.hostConfirms', { name: firstName(plan.author.displayName) });

  const [note, action] = (() => {
    if (plan.status !== 'ACTIVE')
      return [t(plan.status === 'CANCELLED' ? 'plans.cancelled' : 'plans.over'), null];
    switch (plan.myStatus) {
      // The owner has everything in the card of the plan.
      case 'author':
        return [null, null];
      case 'joined':
        return [t('plans.youAreIn'), chat];
      case 'requested':
        return [
          hostDecides,
          <Button
            key="requested"
            compact
            variant="muted"
            label={t('plans.requestSent')}
            accessibilityHint={t('circles.requestedHint')}
            loading={leave.isPending}
            onPress={() => leave.mutate(plan.id, fail)}
          />,
        ];
      case 'declined':
        return [t('plans.declined'), null];
      case 'none':
        if (!plan.isOpen) return [t('plans.closed'), null];
        return [
          hostDecides,
          <Button
            key="join"
            compact
            icon="add"
            label={t('plans.askToJoin')}
            loading={join.isPending}
            onPress={() => join.mutate(plan.id, fail)}
          />,
        ];
    }
  })();

  return (
    <View
      style={[
        styles.footer,
        {
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 10,
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <AppText color="textSecondary" style={styles.flex}>
        {note}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  flex: { flex: 1 },
});
