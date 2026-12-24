/** The longest side a picture is uploaded with. A full-height screenshot stays readable. */
export const MAX_PHOTO_EDGE = 1920;

/** How to shrink a picture to fit, keeping its shape, or null when it already fits. */
export function shrinkTo(
  width: number,
  height: number,
): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= MAX_PHOTO_EDGE) return null;
  return width >= height ? { width: MAX_PHOTO_EDGE } : { height: MAX_PHOTO_EDGE };
}
