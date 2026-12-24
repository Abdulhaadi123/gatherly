import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';

interface VerifiedTickProps {
  size: number;
  /** In the app's colour, where the name beside it is too (small lists). */
  brand?: boolean;
}

/** The scalloped tick beside the name of somebody whose photo was checked. */
export function VerifiedTick({ size, brand = false }: VerifiedTickProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <MaterialCommunityIcons
      name="check-decagram"
      size={size}
      color={brand ? colors.primary : colors.verified}
      accessibilityLabel={t('users.verifiedMember')}
    />
  );
}
