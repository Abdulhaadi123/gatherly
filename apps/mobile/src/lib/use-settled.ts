import { useEffect, useState } from 'react';

/** The text once the person has stopped typing for a moment, so each letter is not a request. */
export function useSettled(value: string, delayMs = 350): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
