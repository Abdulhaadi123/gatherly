import { unwrap } from '@gatherly/api-client';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { publicApi } from '@/lib/public-api';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

/** Development-only proof that app -> typed client -> API works end to end. */
export function ApiStatusCard() {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['meta', 'app-config'],
    queryFn: async () => unwrap(await publicApi.GET('/v1/meta/app-config')),
  });

  return (
    <Card>
      <View style={{ gap: 6 }}>
        <AppText variant="label" color="textSecondary">
          {t('dev.apiStatus')}
        </AppText>

        {query.isPending ? <AppText>…</AppText> : null}

        {query.isError ? (
          <>
            <AppText color="danger" variant="bodyStrong">
              {t('dev.unreachable')}
            </AppText>
            <AppText variant="caption" color="textSecondary">
              {query.error.message}
            </AppText>
            <Button
              label={t('dev.retry')}
              variant="secondary"
              onPress={() => void query.refetch()}
            />
          </>
        ) : null}

        {query.data ? (
          <>
            <AppText color="success" variant="bodyStrong">
              {t('dev.connected')}
            </AppText>
            <AppText variant="caption" color="textSecondary">
              {t('dev.minVersion')}: {query.data.minSupportedAppVersion}
            </AppText>
            <AppText variant="caption" color="textSecondary">
              {t('dev.languages')}: {query.data.languages.map((l) => l.code).join(', ')}
            </AppText>
          </>
        ) : null}
      </View>
    </Card>
  );
}
