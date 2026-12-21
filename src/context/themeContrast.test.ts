import { lightColors, darkColors } from './ThemeContext';

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

type Palette = typeof lightColors;
type Key = keyof Palette;

// [foreground, background, minimum ratio]: 4.5 for text, 3 for icons.
const pairs: [Key, Key, number][] = [
  ['text', 'background', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'surfaceRaised', 4.5],
  ['text', 'tagBg', 4.5],
  ['textSecondary', 'background', 4.5],
  ['textSecondary', 'surface', 4.5],
  ['textTertiary', 'background', 4.5],
  ['textTertiary', 'surface', 4.5],
  ['textTertiary', 'surfaceRaised', 4.5],
  ['inputText', 'inputBg', 4.5],
  ['headerText', 'headerBg', 4.5],
  ['error', 'background', 4.5],
  ['error', 'errorBg', 4.5],
  ['tabActive', 'tabBar', 3],
  ['tabInactive', 'tabBar', 3],
  ['tabActive', 'background', 4.5],
  ['tabActive', 'surface', 4.5],
  ['tabActive', 'surfaceRaised', 4.5],
  ['tabActive', 'accentMuted', 4.5],
  ['primaryText', 'primary', 4.5],
  ['primaryText', 'gradientStart', 4.5],
  ['primaryText', 'gradientEnd', 4.5],
];

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
] as [string, Palette][])('%s palette', (_name, palette) => {
  it.each(pairs)('%s on %s is at least %d:1', (fg, bg, min) => {
    expect(ratio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(min);
  });

  it('is not pure white or pure black on the page background', () => {
    expect(['#ffffff', '#000000']).not.toContain(palette.background.toLowerCase());
  });

  it('has no leftover iOS blue', () => {
    const values = Object.values(palette).map(v => v.toLowerCase());
    expect(values).not.toContain('#007aff');
    expect(values).not.toContain('#0a84ff');
  });
});
