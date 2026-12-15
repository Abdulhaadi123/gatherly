import { AppHeader } from '@/components/AppHeader';
import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/ui/Screen';

export default function DiscoverScreen() {
  return (
    <Screen header={<AppHeader />}>
      <ComingSoon section="discover" phase={2} />
    </Screen>
  );
}
