import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import type { ChatTab } from './logic';

const ACTION = {
  people: '/chats/new',
  circles: '/discover?tab=circles',
  events: '/discover?tab=events',
} as const;

interface ChatsEmptyProps {
  tab: ChatTab;
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
}

/** In place of an empty chat list: still loading, failed, or nothing yet and where to start. */
export function ChatsEmpty({ tab, query }: ChatsEmptyProps) {
  const { colors, shadow } = useTheme();
  const { t } = useTranslation();
  if (query.isPending) return <ActivityIndicator color={colors.primary} style={styles.spinner} />;
  return (
    <View style={styles.empty}>
      <View style={[styles.icon, shadow.card, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name="chatbubbles-outline" size={32} color={colors.primary} />
      </View>
      <AppText variant="heading" align="center">
        {query.isError ? t(errorKey(query.error)) : t(`chat.empty.${tab}.title`)}
      </AppText>
      {query.isError ? (
        <Button label={t('common.retry')} onPress={() => void query.refetch()} />
      ) : (
        <>
          <AppText color="textSecondary" align="center">
            {t(`chat.empty.${tab}.body`)}
          </AppText>
          <Button
            label={t(`chat.empty.${tab}.action`)}
            onPress={() => router.push(ACTION[tab] as Href)}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  spinner: { margin: 32 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 56, paddingHorizontal: 12 },
  icon: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});
