import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type ComponentRef, useState, type Ref } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { GifSheet } from '@/features/gifs/GifSheet';
import { useGifsAvailable } from '@/features/gifs/queries';
import { pickPhoto } from '@/features/media/pick-photo';
import type { Picture } from '@/features/media/upload';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type Comment, type CommentTarget, useAddComment } from './queries';

interface CommentBoxProps {
  target: CommentTarget;
  isAnonymous?: boolean;
  /** The comment being answered, if any. */
  replyTo: Comment | null;
  onDone: () => void;
  inputRef: Ref<ComponentRef<typeof TextInput>>;
  /** Inside a card, after the comments, instead of a bar along the bottom of the screen. */
  inline?: boolean;
  placeholder?: string;
}

/** Picture, words, send. */
export function CommentBox({
  target,
  isAnonymous = false,
  replyTo,
  onDone,
  inputRef,
  inline = false,
  placeholder,
}: CommentBoxProps) {
  const { colors, radius, layout, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const add = useAddComment(target);
  const [body, setBody] = useState('');
  const [image, setImage] = useState<Picture | null>(null);
  const [gif, setGif] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const gifsAvailable = useGifsAvailable();
  const ready = (body.trim().length > 0 || image !== null || gif !== null) && !add.isPending;
  const size = layout.minTouchTarget;
  const round = { width: size, height: size, borderRadius: size / 2 };

  function send() {
    add.mutate(
      { body, isAnonymous, image, gifUrl: gif ?? undefined, parentId: replyTo?.id },
      {
        onSuccess: () => {
          setBody('');
          setImage(null);
          setGif(null);
          onDone();
        },
        onError: sayError,
      },
    );
  }

  async function choosePicture() {
    try {
      const file = await pickPhoto([4, 3]);
      if (!file) return;
      setImage(file);
      setGif(null);
    } catch (e) {
      sayError(e);
    }
  }

  return (
    <View
      style={[
        styles.box,
        !inline && [
          styles.bar,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.surface,
            paddingBottom: insets.bottom + 8,
          },
        ],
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
      {image || gif ? (
        <View style={styles.line}>
          <Image
            source={{ uri: gif ?? image?.uri }}
            style={[styles.thumb, { borderRadius: radius.sm }]}
            contentFit="cover"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.compose.removePicture')}
            onPress={() => {
              setImage(null);
              setGif(null);
            }}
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
        {gifsAvailable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('gifs.title')}
            onPress={() => setChoosing(true)}
            style={[styles.icon, round, styles.outlined, { borderColor: colors.border }]}
          >
            <AppText variant="label">GIF</AppText>
          </Pressable>
        ) : null}
        <TextInput
          ref={inputRef}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={2000}
          placeholder={
            replyTo ? t('posts.replyPlaceholder') : (placeholder ?? t('posts.commentPlaceholder'))
          }
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('posts.commentPlaceholder')}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: fontFamily.regular,
              backgroundColor: inline ? colors.surface : colors.background,
              borderColor: inline ? colors.border : colors.background,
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
      {choosing ? (
        <GifSheet
          onClose={() => setChoosing(false)}
          onPick={({ url }) => {
            setChoosing(false);
            setGif(url);
            setImage(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  thumb: { width: 64, height: 48 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  outlined: { borderWidth: 1 },
  mirrored: { transform: [{ scaleX: -1 }] },
  input: {
    flex: 1,
    borderWidth: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
});
