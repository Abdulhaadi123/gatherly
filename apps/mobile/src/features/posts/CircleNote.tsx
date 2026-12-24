import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { useTheme } from '@/theme/theme';
import { PostFields } from './PostFields';
import { SwitchLine } from './SwitchLine';
import { usePostDraft } from './use-post-draft';

/** Writing on a circle's noticeboard, right above the posts: a paper note held by a piece of tape. */
export function CircleNote({ circleId, onClose }: { circleId: string; onClose: () => void }) {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const draft = usePostDraft(onClose);

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        onPress={onClose}
        style={[styles.close, { minHeight: layout.minTouchTarget }]}
      >
        <Ionicons name="chevron-up" size={20} color={colors.primary} />
        <AppText variant="bodyStrong" color="primary">
          {t('posts.note.close')}
        </AppText>
      </Pressable>
      <View
        style={[
          styles.paper,
          shadow.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={[styles.tape, { backgroundColor: colors.premiumFill }]} />
        <View style={styles.intro}>
          <View style={[styles.pin, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="pin-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('posts.compose.intro')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('posts.note.body')}
            </AppText>
          </View>
        </View>
        {draft.problem ? <Notice tone="error" message={t(draft.problem)} /> : null}
        <PostFields
          compact
          draft={draft}
          placeholder={t('posts.note.placeholder')}
          onPost={() => draft.submit({ circleId, isGlobal: false })}
        >
          <SwitchLine
            label={t('posts.compose.anonymous')}
            value={draft.isAnonymous}
            onValueChange={draft.setAnonymous}
          />
        </PostFields>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  flex: { flex: 1 },
  close: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'flex-start' },
  paper: { borderWidth: 1, borderRadius: 4, padding: 16, gap: 12 },
  tape: {
    position: 'absolute',
    top: -9,
    alignSelf: 'center',
    width: 74,
    height: 18,
    opacity: 0.6,
    transform: [{ rotate: '-1deg' }],
  },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pin: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
