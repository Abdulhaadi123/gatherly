import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useMyCircles } from '@/features/circles/queries';
import { useMe } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { MAX_POST_LENGTH } from './logic';
import { PostFields } from './PostFields';
import { SwitchLine } from './SwitchLine';
import { usePostDraft } from './use-post-draft';

const FEED = 'feed';

/** Writing a post: words, an optional picture or poll, where it goes and whether it carries a name. */
export function PostComposer({ initialCircleId }: { initialCircleId?: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const me = useMe().data;
  const mine = useMyCircles();
  const draft = usePostDraft(() => router.back());
  const [isGlobal, setGlobal] = useState(false);
  const [circleId, setCircleId] = useState<string | undefined>(initialCircleId);
  const [choosing, setChoosing] = useState(false);

  const myCircles = flattenPages(mine.data).filter(
    (c) => c.status === 'APPROVED' && c.myStatus !== 'none' && c.myStatus !== 'requested',
  );
  const targets = [
    { id: FEED, label: t('posts.compose.activityFeed') },
    ...myCircles.map((c) => ({ id: c.id, label: c.name })),
  ];
  const targetLabel = targets.find((o) => o.id === (circleId ?? FEED))?.label ?? null;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader close title={t('posts.compose.title')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {draft.problem ? <Notice tone="error" message={t(draft.problem)} /> : null}

        <Card elevated style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('posts.compose.postTo')}: ${targetLabel}`}
            onPress={() => setChoosing(true)}
            style={styles.intro}
          >
            <View style={[styles.introIcon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="create-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{t('posts.compose.intro')}</AppText>
              <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                {t('posts.compose.postingTo', { target: targetLabel })}
              </AppText>
            </View>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>

          <PostFields
            draft={draft}
            placeholder={t('posts.compose.placeholder')}
            leading={
              <Avatar uri={me?.photos[0]?.url ?? null} name={me?.displayName ?? ''} size={40} />
            }
            onPost={() => draft.submit({ circleId, isGlobal: isGlobal && !circleId })}
          >
            <SwitchLine
              label={t('posts.compose.anonymous')}
              value={draft.isAnonymous}
              onValueChange={draft.setAnonymous}
            />
            {circleId === undefined ? (
              <SwitchLine
                label={t('posts.compose.global')}
                value={isGlobal}
                onValueChange={setGlobal}
              />
            ) : null}
          </PostFields>
        </Card>

        <AppText variant="caption" color="textSecondary" style={styles.count}>
          {t('posts.compose.count', { count: draft.body.length, max: MAX_POST_LENGTH })}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => Alert.alert(t('posts.guidelines.title'), t('posts.guidelines.body'))}
          hitSlop={8}
          style={styles.guidelines}
        >
          <AppText variant="caption" color="primary">
            {t('posts.guidelines.link')}
          </AppText>
        </Pressable>
      </ScrollView>

      <ChoiceSheet
        visible={choosing}
        title={t('posts.compose.postTo')}
        options={targets}
        selected={[circleId ?? FEED]}
        onChange={([picked]) => setCircleId(picked === FEED ? undefined : picked)}
        onClose={() => setChoosing(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 14, paddingTop: 4 },
  card: { gap: 12, padding: 14 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  count: { alignSelf: 'flex-end' },
  guidelines: { alignSelf: 'flex-start' },
  introIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
