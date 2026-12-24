import { useQueryClient } from '@tanstack/react-query';
import { type Href, router, usePathname } from 'expo-router';
import { useLive } from '@/features/chat/live';
import { readCall, refreshCall } from './queries';

/** Listens while the app is open, and brings up the call screen when somebody rings. */
export function IncomingCalls() {
  const client = useQueryClient();
  const inCall = usePathname().startsWith('/calls/');

  useLive((event) => {
    if (event.type !== 'call') return;
    void refreshCall(client, event.callId);
    if (inCall) return;
    void readCall(client, event.callId)
      .then((call) => {
        if (call.status === 'RINGING' && !call.isMine) router.push(`/calls/${call.id}` as Href);
      })
      .catch(() => undefined);
  });
  return null;
}
