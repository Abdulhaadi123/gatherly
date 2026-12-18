import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type ComponentRef, useState, type Ref } from 'react';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import type { PickedFile } from '@/features/profile/upload';
import { useTheme } from '@/theme/theme';
import { type PostComment, useAddComment } from './queries';

interface CommentBoxProps {
  postId: string;
  isAnonymous: boolean;
  /** The comment being answered, if any. */
  replyTo: PostComment | null;
  onDone: () => void;
  inputRef: Ref<ComponentRef<typeof TextInput>>;
}

/** The bar at the bottom of a post: picture, words, send. */
export function CommentBox({ postId, isAnonymous, replyTo, onDone, inputRef }: CommentBoxProps) {
  const { colors, radius, layout, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const add = useAddComment(postId);
  const [body, setBody] = useState('');
  const [image, setImage] = useState<(PickedFile & { sizeBytes: number }) | null>(null);
  const ready = (body.trim().length > 0 || image !== null) && !add.isPending;
  const size = layout.minTouchTarget;
  const round = { width: size, height: size, borderRadius: size / 2 };

  function send() {
    add.mutate(
      { body, isAnonymous, image, parentId: replyTo?.id },
      {
        onSuccess: () => {
          setBody('');
          setImage(null);
          onDone();
        },
        onError: (e) => Alert.alert(t(errorKey(e))),
      },
    );
  }

  async function choosePicture() {
    try {
      const file = await pickPhoto([4, 3]);
      if (file) setImage(file);
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  return (
    <View
      style={[
        styles.box,
        {
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
          paddingBottom: insets.bottom + 8,
        },
      ]}
    >
      {replyTo ? (
        <View style={styles.line}>
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {t('posts.replyingTo', {
              name: replyTo.author?.displayName ?? t('posts.anonymousAuthor'),
            })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.cancelReply')}
            onPress={onDone}
            hitSlop={10}
          >
            <Ionicons name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      {image ? (
        <View style={styles.line}>
          <Image
            source={{ uri: image.uri }}
            style={[styles.thumb, { borderRadius: radius.sm }]}
            contentFit="cover"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.compose.removePicture')}
            onPress={() => setImage(null)}
            hitSlop={10}
          >
            <Ionicons name="close-circle" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.inputRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.compose.addPicture')}
          onPress={() => void choosePicture()}
          style={[styles.icon, round, styles.outlined, { borderColor: colors.border }]}
        >
          <Ionicons name="image-outline" size={22} color={colors.text} />
        </Pressable>
        <TextInput
          ref={inputRef}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={2000}
          placeholder={t(replyTo ? 'posts.replyPlaceholder' : 'posts.commentPlaceholder')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('posts.commentPlaceholder')}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: fontFamily.regular,
              backgroundColor: colors.background,
              borderRadius: radius.lg,
              textAlign: I18nManager.isRTL ? 'right' : 'left',
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.sendComment')}
          accessibilityState={{ disabled: !ready, busy: add.isPending }}
          disabled={!ready}
          onPress={send}
          style={[
            styles.icon,
            round,
            { backgroundColor: colors.primary, opacity: ready ? 1 : 0.45 },
          ]}
        >
          {add.isPending ? (
            <ActivityIndicator color={colors.textOnPrimary} />
          ) : (
            <Ionicons
              name="send"
              size={20}
              color={colors.textOnPrimary}
              style={I18nManager.isRTL ? styles.mirrored : null}
            />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  thumb: { width: 64, height: 48 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  outlined: { borderWidth: 1 },
  mirrored: { transform: [{ scaleX: -1 }] },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
});
