import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, type ReactNode, use } from 'react';
import { I18nManager, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { fontFamily } from '@/theme/tokens';
import { AppText } from './AppText';

/** Small grey UPPERCASE heading above a group of rows ("NOTIFICATIONS"). */
export function SectionLabel({ children }: { children: string }) {
  return (
    <AppText
      variant="label"
      color="textSecondary"
      style={styles.section}
      accessibilityRole="header"
    >
      {children}
    </AppText>
  );
}

/** Whether the rows of the group draw their icons in the app's colour. */
const Tinted = createContext(false);

interface RowGroupProps {
  children: ReactNode;
  /** No card at all: the rows sit straight on the page. */
  plain?: boolean;
  /** A white card without a line around it (the settings page). */
  borderless?: boolean;
  /** Icons in the app's colour: rows that lead somewhere, rather than switches. */
  tinted?: boolean;
}

/** White rounded group holding rows separated by hairlines. */
export function RowGroup({
  children,
  plain = false,
  borderless = false,
  tinted = false,
}: RowGroupProps) {
  const { colors, radius } = useTheme();
  return (
    <Tinted value={tinted}>
      <View
        style={
          plain
            ? undefined
            : [
                styles.group,
                !borderless && styles.edge,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.lg,
                },
              ]
        }
      >
        {children}
      </View>
    </Tinted>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean;
  right?: ReactNode;
  /** Drawn before the text, such as a face. */
  leading?: ReactNode;
}

/** A tappable row with an optional icon, subtitle, value and chevron. 56dp tall: easy to hit. */
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  onPress,
  destructive = false,
  last = false,
  right,
  leading,
}: ListRowProps) {
  const { colors } = useTheme();
  const tinted = use(Tinted);
  const ink = destructive ? colors.danger : tinted ? colors.primary : colors.text;
  const body = (
    <View
      style={[
        styles.row,
        !last && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      {leading}
      {icon ? <Ionicons name={icon} size={20} color={ink} /> : null}
      <View style={styles.rowText}>
        <AppText variant="bodyStrong" color={destructive ? 'danger' : 'text'} style={styles.title}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="textSecondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText variant="body" color="textSecondary">
          {value}
        </AppText>
      ) : null}
      {right}
      {onPress && !right ? (
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.textSecondary}
        />
      ) : null}
    </View>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

interface SwitchRowProps {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  last?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function SwitchRow({
  title,
  subtitle,
  value,
  onValueChange,
  last = false,
  disabled = false,
  icon,
}: SwitchRowProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        !last && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      {icon ? <Ionicons name={icon} size={20} color={colors.text} /> : null}
      <View style={styles.rowText}>
        <AppText variant="bodyStrong" style={styles.title}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="textSecondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24, marginBottom: 8, marginHorizontal: 4 },
  group: { overflow: 'hidden' },
  edge: { borderWidth: 1 },
  title: { fontFamily: fontFamily.bold },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowText: { flex: 1, gap: 2 },
});
