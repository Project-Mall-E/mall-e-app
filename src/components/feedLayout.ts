/** Sizes of the Home photo grid, drawn for a 390 pt wide phone and scaled to the screen. */
export const FEED = {
  sidePad: 16,
  columnGap: 8,
  groupGap: 24,
  radius: 4,
  /** Least space between the two small tiles. */
  smallGap: 8,
  textTopGap: 8,
} as const;

const DESIGN_WIDTH = 390;
const LARGE = { width: 232, height: 388 };
const SMALL = { width: 118, height: 176 };
const FULL_ASPECT_RATIO = 4 / 5;

export function feedSizes(screenWidth: number) {
  const content = screenWidth - FEED.sidePad * 2;
  const designColumns = LARGE.width + SMALL.width;
  const scale = (screenWidth - (DESIGN_WIDTH - designColumns)) / designColumns;
  const smallWidth = Math.round(SMALL.width * scale);
  const pairWidth = (content - FEED.columnGap) / 2;
  return {
    large: { width: content - FEED.columnGap - smallWidth, height: Math.round(LARGE.height * scale) },
    small: { width: smallWidth, height: Math.round(SMALL.height * scale) },
    full: { width: content, height: Math.round(content / FULL_ASPECT_RATIO) },
    pair: { width: pairWidth, height: Math.round(pairWidth / FULL_ASPECT_RATIO) },
  };
}
