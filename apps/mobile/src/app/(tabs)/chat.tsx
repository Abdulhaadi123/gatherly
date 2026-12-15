import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/ui/Screen';

export default function ChatScreen() {
  return (
    <Screen>
      <ComingSoon section="chat" phase={4} />
    </Screen>
  );
}
