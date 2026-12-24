import type { ImageLoadEventData } from 'expo-image';
import { useState } from 'react';

/** As tall as a phone held upright, and as wide as a wide screen; beyond that a picture is cropped. */
const TALLEST = 9 / 16;
const WIDEST = 2;
/** Plenty for a long scroll; the oldest shape is forgotten first. */
const REMEMBERED = 500;
const known = new Map<string, number>();

export const clampShape = (width: number, height: number): number | null =>
  width > 0 && height > 0 ? Math.min(WIDEST, Math.max(TALLEST, width / height)) : null;

const keyOf = (uri: string) => uri.split('?')[0]!;

function remember(key: string, ratio: number) {
  known.set(key, ratio);
  if (known.size > REMEMBERED) known.delete(known.keys().next().value!);
}

/**
 * The width-to-height of a picture shown whole. It is only known once the picture has loaded, so it is
 * remembered: scrolling back, or opening the post, does not make the page jump a second time.
 */
export function usePictureShape(uri: string | undefined, whileLoading: number) {
  const key = uri ? keyOf(uri) : null;
  const [loaded, setLoaded] = useState<{ key: string; ratio: number } | null>(null);
  const ratio = (key && (loaded?.key === key ? loaded.ratio : known.get(key))) || whileLoading;
  return {
    ratio,
    onLoad: ({ source }: Pick<ImageLoadEventData, 'source'>) => {
      const shape = clampShape(source.width, source.height);
      if (!key || !shape || shape === ratio) return;
      remember(key, shape);
      setLoaded({ key, ratio: shape });
    },
  };
}
