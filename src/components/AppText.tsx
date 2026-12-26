// `Text` and `TextInput` in the app's typeface. Import these instead of the React Native ones.
import React, { createContext, useContext } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextInstance,
  type TextProps,
} from 'react-native';
import { fontStyle } from '../theme/typography';

export type TextInputRef = TextInputInstance;

const InsideText = createContext(false);

export function Text({ style, ...props }: TextProps & { ref?: React.Ref<TextInstance> }) {
  const nested = useContext(InsideText);
  const weight = StyleSheet.flatten(style)?.fontWeight;
  // Nested text with no weight of its own keeps the font of the text around it.
  const font = nested && weight == null ? null : fontStyle(weight);
  return (
    <InsideText.Provider value>
      <NativeText {...props} style={[style, font]} />
    </InsideText.Provider>
  );
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: React.Ref<TextInputInstance> }) {
  return <NativeTextInput {...props} style={[style, fontStyle(StyleSheet.flatten(style)?.fontWeight)]} />;
}
