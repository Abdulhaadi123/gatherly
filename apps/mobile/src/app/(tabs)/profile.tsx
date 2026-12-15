import { AppHeader } from '@/components/AppHeader';
import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/ui/Screen';

export default function ProfileScreen() {
  return (
    <Screen header={<AppHeader />}>
      <ComingSoon section="profile" phase={1} />
    </Screen>
  );
}
