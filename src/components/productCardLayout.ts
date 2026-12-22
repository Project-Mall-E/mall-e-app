import { Dimensions } from 'react-native';
import { FEED } from './feedLayout';

/** Space between list header (e.g. search) and the first product row. */
export const GRID_CONTENT_TOP_GAP = 12;

/** Width of one card in ProductGrid: the screen less the side margins and the column gaps. */
export function getProductCardWidth(
  numColumns: 2 | 3 = 2,
  screenWidth = Dimensions.get('window').width,
): number {
  return (screenWidth - FEED.sidePad * 2 - FEED.columnGap * (numColumns - 1)) / numColumns;
}
