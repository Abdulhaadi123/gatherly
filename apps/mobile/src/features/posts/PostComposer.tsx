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
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SelectField } from '@/components/ui/SelectField';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { errorKey } from '@/features/auth/errors';
import { useMyCircles } from '@/features/circles/queries';
import { pickPhoto } from '@/features/profile/pick-photo';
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

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        title={t('posts.compose.title')}
        right={
          <Button
            compact
            label={t('posts.compose.post')}
            loading={create.isPending}
            onPress={submit}
          />
        }
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {problem ? <Notice tone="error" message={t(problem)} /> : null}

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
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.md,
            },
          ]}
        />
        <AppText variant="caption" color="textSecondary">
          {t('posts.compose.count', { count: body.length, max: MAX_POST_LENGTH })}
        </AppText>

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

        <View style={styles.tools}>
          <View style={styles.flex}>
            <Button
              variant="secondary"
              label={t(image ? 'posts.compose.changePicture' : 'posts.compose.addPicture')}
              onPress={() => void choosePicture()}
            />
          </View>
          {!poll ? (
            <View style={styles.flex}>
              <Button
                variant="secondary"
                label={t('posts.compose.addPoll')}
                onPress={() => edit(() => setPoll({ options: ['', ''], allowMultiple: false }))}
              />
            </View>
          ) : null}
        </View>

        <SelectField
          label={t('posts.compose.postTo')}
          value={targetLabel}
          placeholder={t('posts.compose.activityFeed')}
          onPress={() => setChoosing(true)}
        />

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
  input: {
    minHeight: 140,
    borderWidth: 1,
    padding: 14,
    fontSize: 16,
    textAlignVertical: 'top',
  },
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
  tools: { flexDirection: 'row', gap: 10 },
});
