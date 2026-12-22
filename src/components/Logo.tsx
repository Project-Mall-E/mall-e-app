// src/components/Logo.tsx
// Mall-E bubble logo: the "mall•e" wordmark, and its letter "m" as the short mark.
import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { MARK, WORDMARK } from './logoPaths';

const HIGHLIGHT = '#FFFFFF';

/** Width the artwork needs at this height, so that it is never stretched. */
export const logoWidth = (variant: 'mark' | 'wordmark', height: number) => {
  const art = variant === 'mark' ? MARK : WORDMARK;
  return (height * art.width) / art.height;
};

type ArtworkProps = { variant: 'mark' | 'wordmark'; height: number; color: string };

/** The drawing alone, with no screen reader label. */
export const LogoArtwork = ({ variant, height, color }: ArtworkProps) => {
  const art = variant === 'mark' ? MARK : WORDMARK;
  return (
    <Svg width={logoWidth(variant, height)} height={height} viewBox={`0 0 ${art.width} ${art.height}`}>
      <Path testID={`logo-${variant}-shape`} d={art.shape} fill={color} fillRule="evenodd" />
      <Path d={art.highlights} fill={HIGHLIGHT} />
    </Svg>
  );
};

type LogoProps = {
  /** 'mark' is the "m" alone; 'wordmark' is the whole name. */
  variant?: 'mark' | 'wordmark';
  /** Height in px; the width follows the artwork. The Home header row is 40 px, so keep it under that there. */
  height?: number;
};

const Logo = ({ variant = 'wordmark', height = 28 }: LogoProps) => {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Mall-E">
      <LogoArtwork variant={variant} height={height} color={colors.primary} />
    </View>
  );
};

export default Logo;
