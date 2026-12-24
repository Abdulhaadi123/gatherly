import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useMe } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';

export interface NewMatch {
  name: string;
  photo: string | null;
  conversationId: string;
}

/** "It's a match": say hello now, or carry on. */
export function MatchModal({ match, onClose }: { match: NewMatch | null; onClose: () => void }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const me = useMe().data;
  const mine = me?.photos.find((p) => p.isMain)?.url;

  return (
    <AppModal visible={match !== null} transparent animationType="fade" onRequestClose={onClose}>
      {match ? (
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            accessibilityViewIsModal
            style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl }]}
          >
            <View style={styles.faces}>
              <Avatar uri={mine} name={me?.displayName ?? '?'} size={88} />
              <View style={styles.second}>
                <Avatar uri={match.photo} name={match.name} size={88} />
              </View>
            </View>
            <AppText variant="display" color="primary" align="center">
              {t('meet.match.title')}
            </AppText>
            <AppText color="textSecondary" align="center">
              {t('meet.match.body', { name: match.name })}
            </AppText>
            <Button
              label={t('meet.match.hello')}
              onPress={() => {
                onClose();
                router.push(`/chats/${match.conversationId}`);
              }}
            />
            <Button variant="secondary" label={t('meet.match.keep')} onPress={onClose} />
          </View>
        </View>
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { padding: 24, gap: 14 },
  faces: { flexDirection: 'row', justifyContent: 'center' },
  second: { marginStart: -16 },
});
