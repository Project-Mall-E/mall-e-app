/**
 * The furthest gallery page that any part of the screen has shown, counted from 0.
 * A gallery loads photos up to one page past it, so a sideways swipe finds the
 * next photo ready and the rest wait until the user comes near them.
 */
export function pageReached(offsetX: number, pageWidth: number): number {
  // A settled page can be off by a fraction of a point, which is not a swipe.
  return pageWidth > 0 ? Math.max(0, Math.ceil(offsetX / pageWidth - 0.01)) : 0;
}
