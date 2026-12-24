import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ListStatus } from '@/components/ListStatus';
import { usePostHistory } from './queries';

interface PostHistoryProps {
  postId: string;
  onClose: () => void;
}

/** Everything an edited post has said, oldest first. Mount it while it is open. */
export function PostHistory({ postId, onClose }: PostHistoryProps) {
  const { t, i18n } = useTranslation();
  const history = usePostHistory(postId);
  const versions = history.data?.items ?? [];
  const nameOf = (index: number) =>
    t(
      index === versions.length - 1
        ? 'posts.history.now'
        : index === 0
          ? 'posts.history.first'
          : 'posts.history.between',
    );

  return (
    <BottomSheet visible title={t('posts.history.title')} onClose={onClose} closeOnTop>
      {versions.length === 0 ? (
        <ListStatus query={history} emptyText="" />
      ) : (
        versions.map((version, index) => (
          <View key={version.writtenAt} style={styles.version}>
            <AppText variant="bodyStrong" color="primary">
              {`${nameOf(index)} · ${new Date(version.writtenAt).toLocaleString(i18n.language)}`}
            </AppText>
            <AppText>{version.body || t('posts.history.noWords')}</AppText>
          </View>
        ))
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ version: { gap: 4 } });
