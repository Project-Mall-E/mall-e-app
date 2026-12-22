// The app's one typeface. Android cannot pick a custom font file from `fontWeight`,
// so each weight is its own family, and text styles go through `fontStyle`.
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import type { TextStyle } from 'react-native';
import type { Theme as NavigationTheme } from '@react-navigation/native';

export const FONT_ASSETS = { InstrumentSans_500Medium, InstrumentSans_600SemiBold };

let fontsReady = false;

/** Set by the font gate before any app text renders. False keeps the system font. */
export function setFontsReady(ready: boolean) {
  fontsReady = ready;
}

/** Regular and medium text is 500; anything heavier is 600. */
export function fontStyle(weight?: TextStyle['fontWeight']): TextStyle {
  const semibold = weight === 'bold' || Number(weight) >= 600;
  if (!fontsReady) return { fontWeight: semibold ? '600' : '500' };
  return {
    fontFamily: semibold ? 'InstrumentSans_600SemiBold' : 'InstrumentSans_500Medium',
    // The family already is the weight; a second weight makes Android fake bold.
    fontWeight: 'normal',
  };
}

/** Fonts for the navigation headers and tab labels. */
export function navigationFonts(base: NavigationTheme['fonts']): NavigationTheme['fonts'] {
  const medium = { ...base.medium, ...fontStyle('500') } as NavigationTheme['fonts']['medium'];
  const semibold = { ...base.bold, ...fontStyle('600') } as NavigationTheme['fonts']['bold'];
  return { regular: medium, medium, bold: semibold, heavy: semibold };
}
