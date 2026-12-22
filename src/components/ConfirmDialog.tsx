// "Are you sure?" in the app's own dialog, for actions that end a session or delete data.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text } from './AppText';
import { Dialog } from './Dialog';
import { PrimaryButton, SecondaryButton } from './Form';
import { useTheme } from '../context/ThemeContext';

/** How long a follow-up question ignores its confirm button, so a double tap cannot answer it. */
export const FOLLOW_UP_DELAY_MS = 600;

type Request = {
  title: string;
  message: string;
  confirmText: string;
  onConfirm: () => void;
};

/** `confirm` asks; `dialog` must be rendered by the caller. */
export function useConfirm() {
  const { colors } = useTheme();
  // The request is kept after closing so the text stays while the dialog fades out.
  const [request, setRequest] = useState<Request | null>(null);
  const [visible, setVisible] = useState(false);
  const [armed, setArmed] = useState(true);
  const open = useRef(false);
  const answering = useRef(false);

  const confirm = useCallback((next: Request) => {
    open.current = true;
    // Asked from inside an answer, the new button lands where the finger just was.
    setArmed(!answering.current);
    setRequest(next);
    setVisible(true);
  }, []);

  useEffect(() => {
    if (armed) return;
    const timer = setTimeout(() => setArmed(true), FOLLOW_UP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [armed, request]);

  const cancel = () => {
    open.current = false;
    setVisible(false);
  };

  const accept = () => {
    if (!open.current || !request) return;
    cancel();
    answering.current = true;
    try {
      request.onConfirm();
    } finally {
      answering.current = false;
    }
  };

  const dialog = (
    <Dialog
      visible={visible}
      title={request?.title ?? ''}
      onRequestClose={cancel}
      buttons={[
        <SecondaryButton key="cancel" label="Cancel" onPress={cancel} />,
        <PrimaryButton key="confirm" destructive label={request?.confirmText ?? ''} disabled={!armed} onPress={accept} />,
      ]}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 16, lineHeight: 22 }}>{request?.message}</Text>
    </Dialog>
  );

  return { confirm, dialog };
}
