import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { OnboardingWizard } from '@/features/onboarding/OnboardingWizard';
import { useMe } from '@/features/profile/queries';

/** The five sign-up steps a new account goes through before its profile is sent for review. */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const me = useMe();
  if (!me.data)
    return (
      <FormScreen hideBack>
        {me.isError ? <Notice tone="error" message={t('errors.network')} /> : <AppText>…</AppText>}
      </FormScreen>
    );
  // The wizard is its own component so its draft starts from the loaded profile and later refetches do not reset it.
  return <OnboardingWizard me={me.data} />;
}
