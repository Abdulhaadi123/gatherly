import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { ActivityIndicator, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { usePlaceCall } from './queries';

/** The phone in the header of a private chat. */
export function CallButton({ chatId }: { chatId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const place = usePlaceCall();
  if (place.isPending) return <ActivityIndicator color={colors.primary} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('calls.call')}
      hitSlop={12}
      onPress={() =>
        place.mutate(chatId, {
          onSuccess: ({ call }) => router.push(`/calls/${call.id}` as Href),
          onError: sayError,
        })
      }
    >
      <Ionicons name="call-outline" size={23} color={colors.text} />
    </Pressable>
  );
}
