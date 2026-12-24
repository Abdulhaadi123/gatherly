/** The longest side a picture is uploaded with. A full-height screenshot stays readable. */
export const MAX_PHOTO_EDGE = 1920;
/** For a picture cut to a shape (a cover, a post, a profile photo): as wide as the widest phones. */
export const MAX_CUT_EDGE = 1440;

/** How to shrink a picture to fit, keeping its shape, or null when it already fits. */
export function shrinkTo(
  width: number,
  height: number,
  longest = MAX_PHOTO_EDGE,
): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= longest) return null;
  return width >= height ? { width: longest } : { height: longest };
}
