import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { MemberActions } from '@/features/circles/MemberActions';
import { mayManage, runsCircle } from '@/features/circles/create-circle';
import { type CircleMember, useCircle, useCircleMembers } from '@/features/circles/queries';
import { useSettled } from '@/lib/use-settled';
import { useTheme } from '@/theme/theme';

/** Everybody in a circle, with a box to find somebody by name. Who runs it can act on them here. */
export default function CircleMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const members = useCircleMembers(id, { q: useSettled(text.trim()) });
  const myStatus = useCircle(id).data?.myStatus;
  const [acting, setActing] = useState<CircleMember | null>(null);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('circles.members')}
        right={
          runsCircle(myStatus) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('circles.manage.removed')}
              hitSlop={10}
              onPress={() => router.push(`/circles/${id}/removed` as Href)}
            >
              <Ionicons name="person-remove-outline" size={22} color={colors.text} />
            </Pressable>
          ) : undefined
        }
      />
      <View style={{ paddingHorizontal: layout.screenPadding, paddingBottom: 10 }}>
        <TextField
          label={t('circles.searchMembers')}
          hideLabel
          placeholder={t('circles.searchMembers')}
          icon="search"
          maxLength={60}
          value={text}
          onChangeText={setText}
        />
      </View>
      <PagedList
        query={members}
        gap={0}
        keyOf={(member) => member.user.id}
        emptyText={t('chat.find.nothing')}
        render={(member) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={member.user.displayName}
            onPress={() => router.push({ pathname: '/users/[id]', params: { id: member.user.id } })}
            style={styles.row}
          >
            <Avatar uri={member.user.photoUrl} name={member.user.displayName} size={44} />
            <View style={styles.name}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {member.user.displayName}
              </AppText>
              {member.role === 'MEMBER' ? null : (
                <AppText variant="caption" color="primary">
                  {t(member.role === 'OWNER' ? 'circles.owner' : 'circles.admin')}
                </AppText>
              )}
            </View>
            {mayManage(myStatus, member.role) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('circles.manage.actions', { name: member.user.displayName })}
                hitSlop={12}
                onPress={() => setActing(member)}
              >
                <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
              </Pressable>
            ) : (
              <Ionicons
                name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                size={20}
                color={colors.text}
              />
            )}
          </Pressable>
        )}
      />
      {acting ? (
        <MemberActions
          circleId={id}
          member={acting}
          owner={myStatus === 'owner'}
          onClose={() => setActing(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66 },
  name: { flex: 1 },
});
