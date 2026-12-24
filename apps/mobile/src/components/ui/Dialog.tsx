import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppModal } from './AppModal';
import { AppText } from './AppText';

interface DialogProps {
  title: string;
  body?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onClose: () => void;
  /** The buttons, one under the other. */
  children: ReactNode;
}

/** A centred card with a few words and its buttons. Mount it only while it is open. */
export function Dialog({ title, body, icon, onClose, children }: DialogProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <AppModal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityLabel={t('common.close')}
        />
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl }]}>
          {icon ? (
            <Ionicons name={icon} size={30} color={colors.primary} style={styles.icon} />
          ) : null}
          <AppText variant="title" align="center" accessibilityRole="header">
            {title}
          </AppText>
          {body ? (
            <AppText color="textSecondary" align="center">
              {body}
            </AppText>
          ) : null}
          <View style={styles.actions}>{children}</View>
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 20, paddingTop: 24, gap: 10 },
  icon: { alignSelf: 'center' },
  actions: { gap: 8, marginTop: 6 },
});
