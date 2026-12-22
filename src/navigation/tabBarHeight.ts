import type { PlatformOSType } from 'react-native';

/** The tab bar height the navigator uses by default, without the bottom inset. */
const DEFAULT_HEIGHT = 49;
/** Line height of the 11pt tab label at the normal text size. */
const LABEL_LINE_HEIGHT = 15;

/**
 * The navigator gives the tab bar a fixed height, so large text runs into the system
 * gesture bar. Returns a taller height for large text, or undefined to keep the default.
 * iOS keeps the default because the navigator does not scale its tab labels there.
 */
export function tabBarHeight(fontScale: number, bottomInset: number, os: PlatformOSType): number | undefined {
  if (os === 'ios' || fontScale <= 1) return undefined;
  return DEFAULT_HEIGHT + Math.ceil(LABEL_LINE_HEIGHT * (fontScale - 1)) + bottomInset;
}
