import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SwitchRow } from '@/components/ui/rows';
import { useTheme } from '@/theme/theme';
import { MAX_POLL_OPTION_LENGTH, MAX_POLL_OPTIONS, MAX_POST_LENGTH } from './logic';
import { PlayBadge } from './PostVideo';
import type { PostDraft } from './use-post-draft';

interface PostFieldsProps {
  draft: PostDraft;
  placeholder: string;
  /** Lower box, for the noticeboard inside a circle. */
  compact?: boolean;
  /** Drawn beside the words, such as the writer's face. */
  leading?: ReactNode;
  /** Drawn between the post and its buttons. */
  children?: ReactNode;
  onPost: () => void;
}

/** The words, picture, video and poll of a post, and the row of buttons under them. */
export function PostFields({
  draft,
  placeholder,
  compact = false,
  leading,
  children,
  onPost,
}: PostFieldsProps) {
  const { colors, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const { image, video, poll, setPoll } = draft;
  const picture = image?.uri ?? video?.poster?.uri;

  const tool = (
    icon: keyof typeof Ionicons.glyphMap,
    label: 'addPicture' | 'changePicture' | 'addVideo' | 'changeVideo' | 'addPoll',
    onPress: () => void,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`posts.compose.${label}`)}
      onPress={onPress}
      style={[
        styles.tool,
        {
          borderColor: colors.border,
          backgroundColor: colors.primarySoft,
          borderRadius: radius.md,
        },
      ]}
    >
      <Ionicons name={icon} size={22} color={colors.primary} />
    </Pressable>
  );

  return (
    <>
      <View style={styles.writing}>
        {leading}
        <TextInput
          value={draft.body}
          onChangeText={draft.setBody}
          multiline
          autoFocus
          maxLength={MAX_POST_LENGTH}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={placeholder}
          style={[
            styles.input,
            {
              minHeight: compact ? 68 : 92,
              color: colors.text,
              fontFamily: fontFamily.regular,
              backgroundColor: colors.primarySoft,
              borderRadius: radius.md,
            },
          ]}
        />
      </View>

      {image || video ? (
        <View
          style={[styles.preview, { borderRadius: radius.md }]}
          accessibilityLabel={video ? t('posts.compose.videoChosen') : undefined}
        >
          {picture ? (
            <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : null}
          {video ? <PlayBadge /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              video ? 'posts.compose.removeVideo' : 'posts.compose.removePicture',
            )}
            onPress={draft.dropMedia}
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
              onChangeText={(value) =>
                setPoll({ ...poll, options: poll.options.map((o, i) => (i === index ? value : o)) })
              }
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
            onPress={() => setPoll(null)}
          />
        </View>
      ) : null}

      {children}

      <View style={[styles.tools, { borderTopColor: colors.border }]}>
        {tool(
          'image-outline',
          image ? 'changePicture' : 'addPicture',
          () => void draft.choose('picture'),
        )}
        {Platform.OS === 'web'
          ? null
          : tool(
              'videocam-outline',
              video ? 'changeVideo' : 'addVideo',
              () => void draft.choose('video'),
            )}
        {poll
          ? null
          : tool('stats-chart-outline', 'addPoll', () =>
              setPoll({ options: ['', ''], allowMultiple: false }),
            )}
        <View style={styles.flex}>
          <Button
            compact
            icon="paper-plane"
            label={t('posts.compose.post')}
            loading={draft.sending}
            disabled={draft.isEmpty}
            onPress={onPost}
          />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  writing: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, padding: 14, fontSize: 16, textAlignVertical: 'top' },
  preview: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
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
  tool: {
    width: 48,
    height: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
