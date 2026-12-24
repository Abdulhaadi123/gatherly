import { useState } from 'react';
import {
  I18nManager,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { MAX_POST_LENGTH, postProblem } from './logic';
import { type Post, useUpdatePost } from './queries';

interface EditPostProps {
  post: Post;
  onClose: () => void;
}

/** Changing the words of my post, over the page it is on. Mount it while it is open. */
export function EditPost({ post, onClose }: EditPostProps) {
  const { colors, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const update = useUpdatePost(post.id);
  const [body, setBody] = useState(post.body);
  const [problem, setProblem] = useState<string | null>(null);
  const words = body.trim();
  const changed = words !== post.body;

  function save() {
    const hasMedia = post.imageUrls.length > 0 || post.videoUrl !== null || post.poll !== null;
    const wrong = postProblem({ body, hasMedia, poll: null });
    if (wrong) return setProblem(wrong);
    update.mutate(words, { onSuccess: onClose, onError: (e) => setProblem(errorKey(e)) });
  }

  return (
    <AppModal visible animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          // A tap beside it must not throw away what was just written.
          onPress={changed ? undefined : onClose}
          accessibilityLabel={t('common.close')}
        />
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl }]}>
          <AppText variant="heading" accessibilityRole="header">
            {t('posts.edit.title')}
          </AppText>
          <TextInput
            value={body}
            onChangeText={(text) => {
              setBody(text);
              setProblem(null);
            }}
            multiline
            autoFocus
            maxLength={MAX_POST_LENGTH}
            accessibilityLabel={t('posts.edit.words')}
            style={[
              styles.words,
              {
                color: colors.text,
                fontFamily: fontFamily.regular,
                textAlign: I18nManager.isRTL ? 'right' : 'left',
              },
            ]}
          />
          <AppText
            variant="caption"
            color={problem ? 'danger' : 'textSecondary'}
            accessibilityLiveRegion="polite"
          >
            {t(problem ?? 'posts.edit.note')}
          </AppText>
          <View style={styles.actions}>
            <Button compact variant="plain" label={t('common.cancel')} onPress={onClose} />
            <Button
              compact
              variant="link"
              label={t('common.save')}
              loading={update.isPending}
              disabled={!changed}
              onPress={save}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { flexShrink: 1, padding: 18, gap: 12 },
  words: {
    flexShrink: 1,
    minHeight: 76,
    paddingHorizontal: 4,
    paddingVertical: 12,
    fontSize: 16,
    lineHeight: 24,
    textAlignVertical: 'center',
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
