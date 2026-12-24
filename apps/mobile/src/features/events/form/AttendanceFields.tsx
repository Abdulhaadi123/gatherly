import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { TextField } from '@/components/ui/TextField';
import { useFriends } from '@/features/friends/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { AUDIENCES, DEFAULT_CUTOFF_HOURS, type EventDraft, MAX_CO_HOSTS } from '../logic';
import { ToggleCard } from './ToggleCard';

interface AttendanceFieldsProps {
  draft: EventDraft;
  patch: (changes: Partial<EventDraft>) => void;
}

/** Who helps run it, who may come, until when, how many, and whether each one is approved. */
export function AttendanceFields({ draft, patch }: AttendanceFieldsProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [picking, setPicking] = useState(false);
  const friends = flattenPages(useFriends().data).map((c) => ({
    id: c.user.id,
    label: c.user.displayName,
  }));

  return (
    <>
      <View style={styles.section}>
        <View style={styles.head}>
          <AppText variant="heading" style={styles.flex}>
            {t('events.coHosts')}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {draft.coHostIds.length}/{MAX_CO_HOSTS}
          </AppText>
        </View>
        <AppText variant="caption" color="textSecondary">
          {t('events.create.coHostsAbout')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('events.create.inviteCoHosts')}
          onPress={() =>
            friends.length > 0
              ? setPicking(true)
              : Alert.alert(t('plans.create.noFriendsTitle'), t('plans.create.noFriendsBody'))
          }
          style={[
            styles.row,
            {
              borderRadius: radius.md,
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons name="people-outline" size={20} color={colors.primary} />
          <AppText variant="bodyStrong" color="primary" style={styles.flex}>
            {draft.coHostIds.length > 0
              ? t('events.create.coHostCount', { count: draft.coHostIds.length })
              : t('events.create.inviteCoHosts')}
          </AppText>
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={18}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>

      <View style={styles.section}>
        <AppText>{t('events.create.who')}</AppText>
        <View style={styles.chips}>
          {AUDIENCES.map((key) => (
            <Chip
              key={key}
              label={t(`events.audience.${key}`)}
              selected={draft.audience === key}
              onPress={() => patch({ audience: key })}
            />
          ))}
        </View>
        <AppText variant="caption" color="textSecondary">
          {t('events.create.whoFixed')}
        </AppText>
      </View>

      <TextField
        caps
        label={t('events.create.cutoff')}
        placeholder={String(DEFAULT_CUTOFF_HOURS)}
        value={draft.cutoff}
        onChangeText={(cutoff) => patch({ cutoff })}
        keyboardType="number-pad"
        maxLength={2}
        hint={t('events.create.cutoffHint')}
      />
      <TextField
        caps
        optional
        label={t('events.create.capacity')}
        placeholder={t('events.create.unlimited')}
        value={draft.capacity}
        onChangeText={(capacity) => patch({ capacity })}
        keyboardType="number-pad"
        maxLength={5}
        hint={t('events.create.capacityHint')}
      />
      <ToggleCard
        icon="person-add-outline"
        warnWhenOff
        checked={draft.requiresApproval}
        onChange={(requiresApproval) => patch({ requiresApproval })}
        title={t(draft.requiresApproval ? 'events.create.approvalOn' : 'events.create.approvalOff')}
        body={t('events.create.approvalHint')}
      />

      <ChoiceSheet
        visible={picking}
        title={t('events.coHosts')}
        options={friends}
        selected={draft.coHostIds}
        max={MAX_CO_HOSTS}
        onChange={(coHostIds) => patch({ coHostIds })}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    minHeight: 52,
    borderWidth: 1,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
