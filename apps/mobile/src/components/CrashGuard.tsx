import { Component, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';

/**
 * Catches a mistake in any screen, which would otherwise close the whole app, and offers a fresh
 * start. The person stays signed in. A crash reporter belongs in `componentDidCatch`.
 */
export class CrashGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    if (__DEV__) console.error(error);
  }

  override render() {
    return this.state.failed ? (
      <Sorry onRetry={() => this.setState({ failed: false })} />
    ) : (
      this.props.children
    );
  }
}

function Sorry({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppText variant="title" align="center">
        {t('crash.title')}
      </AppText>
      <AppText color="textSecondary" align="center">
        {t('crash.body')}
      </AppText>
      <Button label={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28 },
});
