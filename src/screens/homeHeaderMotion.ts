// Layout and scroll maths for the sticky Home header.
import { HEADER_TOP_PAD, HEADER_TITLE_ROW_HEIGHT } from '../navigation/ScreenHeader';
import { SEARCH_BAR_HEIGHT } from '../components/SearchBar';
import { logoWidth } from '../components/Logo';

export const SEARCH_GAP = 12;
export const HEADER_BOTTOM_PAD = 12;
export const HEADER_SIDE_PAD = 16;
export const LOGO_MARK_HEIGHT = 20;
export const LOGO_MARK_WIDTH = logoWidth('mark', LOGO_MARK_HEIGHT);
export const MARK_GAP = 10;

/** Row of filter chips under the search row. It stays visible when the header collapses. */
export const CHIPS_ROW_HEIGHT = 44;
/** Full header: wordmark row, search row, then the chips row. */
export const HEADER_FULL_HEIGHT =
  HEADER_TOP_PAD + HEADER_TITLE_ROW_HEIGHT + SEARCH_GAP + SEARCH_BAR_HEIGHT + HEADER_BOTTOM_PAD + CHIPS_ROW_HEIGHT;
/** Collapsed search part: the search row alone with 4 px above and below (56 px). */
export const COLLAPSED_PAD = 4;
export const HEADER_COLLAPSED_SEARCH_HEIGHT = SEARCH_BAR_HEIGHT + COLLAPSED_PAD * 2;
/** Collapsed header: the search part plus the chips row. */
export const HEADER_COLLAPSED_HEIGHT = HEADER_COLLAPSED_SEARCH_HEIGHT + CHIPS_ROW_HEIGHT;
/** Search row top edge in each state. */
export const SEARCH_TOP_FULL = HEADER_TOP_PAD + HEADER_TITLE_ROW_HEIGHT + SEARCH_GAP;
export const SEARCH_TOP_COLLAPSED = COLLAPSED_PAD;
/** Scroll distance (px) over which the header changes state. */
export const COLLAPSE_RANGE = 60;

/** 0 at the top of the list, 1 once fully collapsed; clamped at both ends. */
export function collapseProgress(scrollY: number): number {
  if (!(scrollY > 0)) return 0;
  return Math.min(scrollY / COLLAPSE_RANGE, 1);
}
