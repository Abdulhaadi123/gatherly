import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { errorKey } from '@/features/auth/errors';
import { useMyCircles } from '@/features/circles/queries';
import { pickPhoto } from '@/features/profile/pick-photo';
import { useMe } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import {
  MAX_POLL_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MAX_POST_LENGTH,
  type PollDraft,
  postProblem,
} from './logic';
import { type NewPost, useCreatePost } from './queries';

const FEED = 'feed';

/** Writing a post: words, an optional picture or poll, where it goes and whether it carries a name. */
export function PostComposer({ initialCircleId }: { initialCircleId?: string }) {
  const { colors, radius, layout, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const create = useCreatePost();
  const me = useMe().data;
  const mine = useMyCircles();

  const [body, setBody] = useState('');
  const [image, setImage] = useState<NewPost['image']>(null);
  const [poll, setPoll] = useState<PollDraft | null>(null);
  const [isAnonymous, setAnonymous] = useState(false);
  const [isGlobal, setGlobal] = useState(false);
  const [circleId, setCircleId] = useState<string | undefined>(initialCircleId);
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const myCircles = flattenPages(mine.data).filter(
    (c) => c.status === 'APPROVED' && c.myStatus !== 'none' && c.myStatus !== 'requested',
  );
  const targets = [
    { id: FEED, label: t('posts.compose.activityFeed') },
    ...myCircles.map((c) => ({ id: c.id, label: c.name })),
  ];
  const targetLabel = targets.find((o) => o.id === (circleId ?? FEED))?.label ?? null;

  function edit(change: () => void) {
    change();
    setProblem(null);
  }

  function submit() {
    const wrong = postProblem({ body, hasImage: image !== null, poll });
    setProblem(wrong);
    if (wrong) return;
    create.mutate(
      { body, image, poll, isAnonymous, isGlobal: isGlobal && !circleId, circleId },
      {
        onSuccess: () => router.back(),
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  async function choosePicture() {
    try {
      const file = await pickPhoto([4, 3]);
      if (file) edit(() => setImage(file));
    } catch (e) {
      setProblem(errorKey(e));
    }
  }

  const setOption = (index: number, value: string) =>
    edit(() =>
      setPoll((p) => p && { ...p, options: p.options.map((o, i) => (i === index ? value : o)) }),
    );

  const tool = (
    icon: keyof typeof Ionicons.glyphMap,
    label: 'addPicture' | 'changePicture' | 'addPoll',
    onPress: () => void,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`posts.compose.${label}`)}
      onPress={onPress}
      style={[styles.tool, { borderColor: colors.border, borderRadius: radius.md }]}
    >
      <Ionicons name={icon} size={22} color={colors.primary} />
    </Pressable>
  );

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
        {problem ? <Notice tone="error" message={t(problem)} /> : null}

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

          <View style={styles.writing}>
            <Avatar uri={me?.photos[0]?.url ?? null} name={me?.displayName ?? ''} size={40} />
            <TextInput
              value={body}
              onChangeText={(value) => edit(() => setBody(value))}
              multiline
              autoFocus
              maxLength={MAX_POST_LENGTH}
              placeholder={t('posts.compose.placeholder')}
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel={t('posts.compose.placeholder')}
              style={[
                styles.input,
                {
                  color: colors.text,
                  fontFamily: fontFamily.regular,
                  backgroundColor: colors.primarySoft,
                  borderRadius: radius.md,
                },
              ]}
            />
          </View>

          {image ? (
            <View>
              <Image
                source={{ uri: image.uri }}
                style={[styles.preview, { borderRadius: radius.md }]}
                contentFit="cover"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('posts.compose.removePicture')}
                onPress={() => setImage(null)}
                style={[styles.remove, { backgroundColor: colors.overlay }]}
              >
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : null}

          {poll ? (
            <View
              style={[
                styles.poll,
                {
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              {poll.options.map((option, index) => (
                <TextInput
                  key={index}
                  value={option}
                  onChangeText={(value) => setOption(index, value)}
                  maxLength={MAX_POLL_OPTION_LENGTH}
                  placeholder={t('posts.compose.option', { number: index + 1 })}
                  placeholderTextColor={colors.textSecondary}
                  accessibilityLabel={t('posts.compose.option', { number: index + 1 })}
                  style={[
                    styles.option,
                    {
                      color: colors.text,
                      fontFamily: fontFamily.regular,
                      borderColor: colors.border,
                      borderRadius: radius.md,
                    },
                  ]}
                />
              ))}
              {poll.options.length < MAX_POLL_OPTIONS ? (
                <Button
                  variant="secondary"
                  label={t('posts.compose.addOption')}
                  onPress={() => setPoll({ ...poll, options: [...poll.options, ''] })}
                />
              ) : null}
              <SwitchRow
                title={t('posts.compose.multipleChoice')}
                value={poll.allowMultiple}
                onValueChange={(allowMultiple) => setPoll({ ...poll, allowMultiple })}
                last
              />
              <Button
                variant="secondary"
                label={t('posts.compose.removePoll')}
                onPress={() => edit(() => setPoll(null))}
              />
            </View>
          ) : null}

          <View style={[styles.tools, { borderTopColor: colors.border }]}>
            {tool(
              'image-outline',
              image ? 'changePicture' : 'addPicture',
              () => void choosePicture(),
            )}
            {!poll
              ? tool('stats-chart-outline', 'addPoll', () =>
                  edit(() => setPoll({ options: ['', ''], allowMultiple: false })),
                )
              : null}
            <View style={styles.flex} />
            <Button
              compact
              icon="paper-plane"
              label={t('posts.compose.post')}
              loading={create.isPending}
              onPress={submit}
            />
          </View>
          <AppText variant="caption" color="textSecondary">
            {t('posts.compose.count', { count: body.length, max: MAX_POST_LENGTH })}
          </AppText>
        </Card>

        <RowGroup>
          <SwitchRow
            title={t('posts.compose.anonymous')}
            subtitle={t('posts.compose.anonymousHint')}
            value={isAnonymous}
            onValueChange={setAnonymous}
            last={circleId !== undefined}
          />
          {circleId === undefined ? (
            <SwitchRow
              title={t('posts.compose.global')}
              subtitle={t('posts.compose.globalHint')}
              value={isGlobal}
              onValueChange={setGlobal}
              last
            />
          ) : null}
        </RowGroup>

        <Pressable
          accessibilityRole="button"
          onPress={() => Alert.alert(t('posts.guidelines.title'), t('posts.guidelines.body'))}
          hitSlop={8}
        >
          <AppText variant="caption" color="primary" align="center">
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
  introIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  writing: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minHeight: 120, padding: 14, fontSize: 16, textAlignVertical: 'top' },
  preview: { width: '100%', aspectRatio: 4 / 3 },
  remove: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  poll: { borderWidth: 1, padding: 12, gap: 10 },
  option: { minHeight: 48, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tool: { width: 48, height: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
