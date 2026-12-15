import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { ListRow, RowGroup } from '@/components/ui/rows';
import { useLoginMethods } from '@/features/auth/queries';

const ICON = { EMAIL: 'mail-outline', GOOGLE: 'logo-google', APPLE: 'logo-apple' } as const;

/** How this account can sign in. */
export default function LoginMethodsScreen() {
  const { t, i18n } = useTranslation();
  const methods = useLoginMethods();

  return (
    <FormScreen title={t('settings.loginMethods')}>
      <AppText variant="body" color="textSecondary">
        {t('settings.loginMethodsBody')}
      </AppText>
      {methods.isError ? <Notice tone="error" message={t('errors.network')} /> : null}
      <RowGroup>
        {(methods.data?.methods ?? []).map((m, i, all) => (
          <ListRow
            key={m.provider}
            icon={ICON[m.provider]}
            title={t(`settings.providers.${m.provider}`)}
            subtitle={t('settings.addedOn', {
              date: new Date(m.createdAt).toLocaleDateString(i18n.language),
            })}
            last={i === all.length - 1}
          />
        ))}
      </RowGroup>
    </FormScreen>
  );
}
