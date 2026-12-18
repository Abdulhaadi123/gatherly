import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { errorKey } from '@/features/auth/errors';
import { useFriends } from '@/features/friends/queries';
import { pickPhoto } from '@/features/profile/pick-photo';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import {
  MAX_FRIENDS_COUNT,
  MAX_TITLE_LENGTH,
  type PlanDraft,
  dayOptions,
  parseDay,
} from '../logic';

interface StepProps {
  draft: PlanDraft;
  patch: (changes: Partial<PlanDraft>) => void;
  /** Set when the plan is being made inside a circle. */
  circleId?: string;
}

/** Title, picture, who comes, when and roughly where. */
export function DetailsStep({ draft, patch, circleId }: StepProps) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const friends = useFriends();
  const [tagging, setTagging] = useState(false);
  const friendOptions = flattenPages(friends.data).map((c) => ({
    id: c.user.id,
    label: c.user.displayName,
  }));

  async function chooseCover() {
    try {
      const file = await pickPhoto([4, 3]);
      if (file) patch({ cover: file });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  const dayTile = (day: string | null, label: string) => {
    const selected = draft.day === day;
    return (
      <Pressable
        key={day ?? 'any'}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={() => patch({ day })}
        style={[
          styles.day,
          {
            borderRadius: radius.md,
            borderColor: selected ? colors.primary : colors.border,
            backgroundColor: selected ? colors.primarySoft : colors.surface,
          },
        ]}
      >
        <AppText variant="bodyStrong" color={selected ? 'primary' : 'text'} align="center">
          {label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <>
      <Card elevated style={styles.titleCard}>
        <TextField
          label={t('plans.create.titleLabel')}
          value={draft.title}
          onChangeText={(title) => patch({ title })}
          maxLength={MAX_TITLE_LENGTH}
          hint={t('plans.create.titleCount', {
            count: draft.title.length,
            max: MAX_TITLE_LENGTH,
          })}
        />
      </Card>

      {draft.cover ? (
        <Image
          source={{ uri: draft.cover.uri }}
          style={[styles.cover, { borderRadius: radius.md }]}
          contentFit="cover"
        />
      ) : null}
      <Button
        variant="secondary"
        label={t(draft.cover ? 'plans.create.changeCover' : 'plans.create.addCover')}
        onPress={() => void chooseCover()}
      />
      {draft.cover ? (
        <Button
          variant="secondary"
          label={t('plans.create.removeCover')}
          onPress={() => patch({ cover: null })}
        />
      ) : null}

      <Card style={styles.stepper}>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{t('plans.create.friendsCount')}</AppText>
          <AppText variant="caption" color="textSecondary">
            {draft.friendsCount === 0
              ? t('plans.create.justMe')
              : t('plans.bringing', { count: draft.friendsCount })}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('plans.create.fewer')}
          disabled={draft.friendsCount === 0}
          onPress={() => patch({ friendsCount: draft.friendsCount - 1 })}
          hitSlop={8}
        >
          <Ionicons
            name="remove-circle-outline"
            size={34}
            color={draft.friendsCount === 0 ? colors.border : colors.primary}
          />
        </Pressable>
        <AppText variant="heading" style={styles.count} align="center">
          {draft.friendsCount}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('plans.create.more')}
          disabled={draft.friendsCount === MAX_FRIENDS_COUNT}
          onPress={() => patch({ friendsCount: draft.friendsCount + 1 })}
          hitSlop={8}
        >
          <Ionicons
            name="add-circle-outline"
            size={34}
            color={draft.friendsCount === MAX_FRIENDS_COUNT ? colors.border : colors.primary}
          />
        </Pressable>
      </Card>

      <SelectField
        label={t('plans.create.tagLabel')}
        value={
          draft.taggedFriendIds.length > 0
            ? t('plans.create.taggedCount', { count: draft.taggedFriendIds.length })
            : null
        }
        placeholder={t('plans.create.tagPlaceholder')}
        onPress={() =>
          friendOptions.length > 0
            ? setTagging(true)
            : Alert.alert(t('plans.create.noFriendsTitle'), t('plans.create.noFriendsBody'))
        }
      />

      <RowGroup>
        {circleId ? null : (
          <SwitchRow
            title={t('plans.create.friendsOnly')}
            subtitle={t('plans.create.friendsOnlyHint')}
            value={draft.friendsOnly}
            onValueChange={(friendsOnly) => patch({ friendsOnly })}
          />
        )}
        <SwitchRow
          title={t('plans.create.firstTimers')}
          subtitle={t('plans.create.firstTimersHint')}
          value={draft.firstTimersWelcome}
          onValueChange={(firstTimersWelcome) => patch({ firstTimersWelcome })}
          last
        />
      </RowGroup>

      <AppText variant="bodyStrong">{t('plans.create.dayLabel')}</AppText>
      <View style={styles.days}>
        {dayOptions(new Date()).map((day, index) =>
          dayTile(
            day,
            index === 0
              ? t('plans.create.today')
              : index === 1
                ? t('plans.create.tomorrow')
                : parseDay(day).toLocaleDateString(i18n.language, {
                    weekday: 'short',
                    day: 'numeric',
                  }),
          ),
        )}
        {dayTile(null, t('plans.anyDay'))}
      </View>

      <TextField
        label={t('plans.create.areaLabel')}
        value={draft.area}
        onChangeText={(area) => patch({ area })}
        maxLength={120}
        hint={t('plans.create.areaHint')}
      />

      <ChoiceSheet
        visible={tagging}
        title={t('plans.create.tagLabel')}
        options={friendOptions}
        selected={draft.taggedFriendIds}
        max={10}
        onChange={(taggedFriendIds) => patch({ taggedFriendIds })}
        onClose={() => setTagging(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleCard: { padding: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { minWidth: 28 },
  cover: { width: '100%', aspectRatio: 4 / 3 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: {
    width: '31%',
    flexGrow: 1,
    minHeight: 48,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});
