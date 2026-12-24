import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useTheme } from '@/theme/theme';

/** "At your own risk", with the advice behind it one tap away. Stands wherever something is sold. */
export function RiskNote() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <View style={styles.line}>
        <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
        <AppText color="textSecondary" style={styles.words}>
          {t('thrift.risk')}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setOpen(true)}>
          <AppText variant="bodyStrong" color="primary">
            {t('thrift.learnMore')}
          </AppText>
        </Pressable>
      </View>
      {open ? (
        <Dialog
          title={t('thrift.safety.title')}
          body={t('thrift.safety.body')}
          onClose={() => setOpen(false)}
        >
          <Button variant="outlined" label={t('common.ok')} onPress={() => setOpen(false)} />
        </Dialog>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  words: { flexShrink: 1 },
});
