import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';
import { type Relationship, useConnect, useRespond } from './queries';

interface PersonRowProps {
  user: {
    id: string;
    displayName: string;
    photoUrl: string | null;
    city: string | null;
    ageRange: string | null;
  };
  /** Right-hand actions (buttons). */
  children?: ReactNode;
  /** Open their profile when the row is tapped. */
  linkToProfile?: boolean;
}

/** Photo, name and a line of detail, with optional actions on the end. Used in every list of people. */
export function PersonRow({ user, children, linkToProfile = true }: PersonRowProps) {
  const { colors } = useTheme();
  const detail = [user.ageRange, user.city].filter(Boolean).join(' · ');
  const body = (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Avatar uri={user.photoUrl} name={user.displayName} size={52} />
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {user.displayName}
        </AppText>
        {detail ? (
          <AppText variant="caption" color="textSecondary" numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
  return linkToProfile ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={user.displayName}
      onPress={() => router.push({ pathname: '/users/[id]', params: { id: user.id } })}
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** The right button for a relationship: Connect, Request sent, Accept/Decline, or "Friends". */
export function RelationshipAction({
  userId,
  relationship,
}: {
  userId: string;
  relationship: Relationship;
}) {
  const { t } = useTranslation();
  const connect = useConnect();
  const respond = useRespond();

  switch (relationship.state) {
    case 'none':
      return (
        <Button
          label={t('friends.connect')}
          onPress={() => connect.mutate(userId)}
          loading={connect.isPending}
        />
      );
    case 'request_sent':
      return (
        <Button
          label={t('friends.requestSent')}
          variant="secondary"
          disabled
          onPress={() => undefined}
        />
      );
    case 'request_received':
      return (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('friends.accept')}
              onPress={() => respond.mutate({ id: relationship.connectionId!, action: 'accept' })}
              loading={respond.isPending}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('friends.decline')}
              variant="secondary"
              onPress={() => respond.mutate({ id: relationship.connectionId!, action: 'decline' })}
            />
          </View>
        </View>
      );
    case 'connected':
      return (
        <Button
          label={t('friends.friends')}
          variant="secondary"
          disabled
          onPress={() => undefined}
        />
      );
  }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
});
