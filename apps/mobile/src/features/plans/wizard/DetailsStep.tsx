import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { useFriends } from '@/features/friends/queries';
import { pickPhoto } from '@/features/media/pick-photo';
import { flattenPages } from '@/lib/paging';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { MAX_TITLE_LENGTH, type PlanDraft } from '../logic';
import { DayField, FriendsCount } from './PlanFields';

interface StepProps {
  draft: PlanDraft;
  patch: (changes: Partial<PlanDraft>) => void;
  /** Set when the plan is being made inside a circle. */
  circleId?: string;
}

/** Title, picture, who comes, when and roughly where. */
export function DetailsStep({ draft, patch, circleId }: StepProps) {
  const { t } = useTranslation();
  const { radius } = useTheme();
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
      sayError(e);
    }
  }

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

      <FriendsCount
        count={draft.friendsCount}
        onChange={(friendsCount) => patch({ friendsCount })}
      />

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

      <DayField day={draft.day} onChange={(day) => patch({ day })} />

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
  titleCard: { padding: 14 },
  cover: { width: '100%', aspectRatio: 4 / 3 },
});
