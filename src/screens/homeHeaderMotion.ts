// Layout and scroll maths for the slim Home header: a logo row, a tabs row and, when the
// filters are changed, a row of active filters. Scrolling down hides the logo row only.

export const HEADER_ROW_HEIGHT = 52;
export const TABS_ROW_HEIGHT = 44;
export const FILTER_ROW_HEIGHT = 44;
export const HEADER_BORDER_WIDTH = 1;
export const HEADER_SIDE_PAD = 16;
export const WORDMARK_WIDTH = 104;
export const ICON_TOUCH_SIZE = 44;
export const ICON_SIZE = 24;
/** Scroll distance (px) over which the logo row leaves. It moves with the list. */
export const COLLAPSE_RANGE = HEADER_ROW_HEIGHT;

export function headerHeights(filterRow: boolean): { full: number; collapsed: number } {
  const collapsed = TABS_ROW_HEIGHT + (filterRow ? FILTER_ROW_HEIGHT : 0) + HEADER_BORDER_WIDTH;
  return { full: HEADER_ROW_HEIGHT + collapsed, collapsed };
}

/** 0 at the top of the list, 1 once fully collapsed; clamped at both ends. */
export function collapseProgress(scrollY: number): number {
  if (!(scrollY > 0)) return 0;
  return Math.min(scrollY / COLLAPSE_RANGE, 1);
}
