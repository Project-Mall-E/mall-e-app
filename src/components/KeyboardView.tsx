// A full-screen view that keeps its bottom above the keyboard.
import React, { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, type ViewProps } from 'react-native';

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return open;
}

export default function KeyboardView(props: ViewProps) {
  const open = useKeyboardOpen();

  // Android keeps some of the padding after the keyboard closes, which lifts the
  // bottom button, so the padding counts only while the keyboard is open.
  return <KeyboardAvoidingView {...props} behavior="padding" enabled={Platform.OS === 'ios' || open} />;
}
