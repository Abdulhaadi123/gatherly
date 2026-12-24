import { focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

/**
 * A phone has no window focus. Coming back to the app is what should refresh what went stale while
 * the person was away: a receipt checked, a request accepted, a seat given.
 */
export function watchAppFocus(): () => void {
  const listener = AppState.addEventListener('change', (state) =>
    focusManager.setFocused(state === 'active'),
  );
  return () => listener.remove();
}
