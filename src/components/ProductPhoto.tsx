// One product photo, loaded at the width of its place on the screen.
import React, { useState } from 'react';
import { PixelRatio } from 'react-native';
import { Image, ImageProps } from 'expo-image';
import { photoUrl } from '../utils/photoUrl';
import { productImageSource } from '../utils/productImage';

type ProductPhotoProps = Omit<ImageProps, 'source' | 'onError'> & {
  /** The photo link as the product has it. */
  link: string | null | undefined;
  /** Width of the photo's place, in layout points. */
  width: number;
  /** Called when the saved link fails too. */
  onError?: () => void;
};

export default function ProductPhoto({ link, width, onError, ...imageProps }: ProductPhotoProps) {
  const sized = link ? photoUrl(link, PixelRatio.getPixelSizeForLayoutSize(width)) : link;
  // The resized link that failed, so a reused view tries the next photo's resized link.
  const [failed, setFailed] = useState<string | null>(null);
  const useSaved = sized === link || failed === sized;

  return (
    <Image
      {...imageProps}
      source={productImageSource(useSaved ? link : sized)}
      onError={() => (useSaved ? onError?.() : setFailed(sized ?? null))}
    />
  );
}
