import { View } from 'react-native';
import { ApiStatusCard } from '@/components/ApiStatusCard';
import { AppHeader } from '@/components/AppHeader';
import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/ui/Screen';

export default function HomeScreen() {
  return (
    <Screen header={<AppHeader />}>
      {__DEV__ ? (
        <View style={{ marginTop: 8 }}>
          <ApiStatusCard />
        </View>
      ) : null}
      <ComingSoon section="home" phase={2} />
    </Screen>
  );
}
