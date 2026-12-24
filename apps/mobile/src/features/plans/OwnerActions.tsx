import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useOpenChat } from '@/features/chat/queries';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type PlanDetail, useUpdatePlan } from './queries';

interface OwnerActionsProps {
  plan: PlanDetail;
  onShare: () => void;
}

/** On my own plan: take answers or not, choose who joins, open the group's chat, send it on. */
export function OwnerActions({ plan, onShare }: OwnerActionsProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const update = useUpdatePlan(plan.id);
  const openChat = useOpenChat();
  const hasGroup = plan.joinedCount > 0;
  const waiting =
    plan.pendingRequests > 0 ? t('plans.seeRequests', { count: plan.pendingRequests }) : null;
  const choose = () => router.push(`/plans/${plan.id}/requests` as Href);

  return (
    <>
      <View style={styles.line}>
        <Ionicons
          name={plan.isOpen ? 'people-outline' : 'lock-closed-outline'}
          size={18}
          color={colors.warning}
        />
        <AppText style={styles.flex}>
          {t(plan.isOpen ? 'plans.openForResponses' : 'plans.closed')}
        </AppText>
        <Button
          small
          variant={plan.isOpen ? 'dangerOutlined' : 'outlined'}
          label={t(plan.isOpen ? 'plans.close' : 'plans.reopen')}
          loading={update.isPending}
          onPress={() => update.mutate({ isOpen: !plan.isOpen }, { onError: sayError })}
        />
      </View>

      <View style={[styles.line, styles.hint]}>
        <Ionicons name="people-outline" size={18} color={colors.textSecondary} />
        <AppText style={styles.flex}>
          {hasGroup ? t('plans.groupOn') : (waiting ?? t('plans.groupHint'))}
        </AppText>
      </View>
      {hasGroup ? (
        <Button
          boxy
          icon="chatbubbles-outline"
          label={t('chat.planChat')}
          loading={openChat.isPending}
          onPress={() => openChat.mutate({ kind: 'plan', refId: plan.id })}
        />
      ) : (
        <Button boxy icon="people-outline" label={t('plans.createGroup')} onPress={choose} />
      )}
      {hasGroup && waiting ? (
        <Button boxy variant="outlined" label={waiting} onPress={choose} />
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={onShare}
        style={[styles.share, { borderColor: colors.border, borderRadius: radius.md }]}
      >
        <Ionicons name="share-outline" size={20} color={colors.text} />
        <AppText variant="bodyStrong" style={styles.flex}>
          {t('plans.shareWithFriend')}
        </AppText>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.textSecondary}
        />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hint: { alignItems: 'flex-start', marginTop: 10 },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
});
