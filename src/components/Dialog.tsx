// The one look of every dialog and bottom sheet: corner radius, title, option rows and buttons.
import React, { cloneElement, type ReactElement, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import KeyboardView from './KeyboardView';
import { useTheme } from '../context/ThemeContext';

export const DIALOG_RADIUS = 20;
const BACKDROP = 'rgba(0,0,0,0.5)';

type DialogProps = {
  visible: boolean;
  title: string;
  /** Android Back. */
  onRequestClose: () => void;
  onShow?: () => void;
  /** With a label, a press beside the card closes the dialog. */
  backdropLabel?: string;
  children?: ReactNode;
  /** Stays in view under a long body, for example an error. */
  footer?: ReactNode;
  /** Buttons under the body; they sit side by side and share the width. */
  buttons?: ReactElement<{ fill?: boolean }>[];
};

/**
 * A centered card over the screen. A scroll view that renders a dialog with a text field, however far
 * up, needs keyboardShouldPersistTaps="handled". Without it, the first press on a dialog button only
 * closes the keyboard.
 */
export function Dialog({ visible, title, onRequestClose, onShow, backdropLabel, children, footer, buttons }: DialogProps) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} onShow={onShow}>
      <KeyboardView style={styles.backdrop}>
        {backdropLabel ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onRequestClose}
            accessibilityRole="button"
            accessibilityLabel={backdropLabel}
          />
        ) : null}
        <View style={[styles.card, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
          <Text style={[styles.title, styles.cardTitle, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
          {buttons?.length ? (
            <View style={styles.buttons}>
              {buttons.map((button) => (
                <View key={button.key} style={styles.button}>
                  {cloneElement(button, { fill: true })}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </KeyboardView>
    </Modal>
  );
}

type SheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** A panel that slides up from the bottom, with a title and a close button. The content clears the system bar. */
export function Sheet({ visible, title, onClose, children }: SheetProps) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetBackdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surfaceRaised }]}>
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, styles.sheetTitle, { color: colors.text }]} accessibilityRole="header">
              {title}
            </Text>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

/** One choice in a dialog: a label over a thin line, with a check mark when picked. */
export function DialogOption({
  label,
  selected,
  multi,
  onPress,
}: {
  label: string;
  selected: boolean;
  /** Several choices can be picked (a checkbox, not a radio button). */
  multi?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      style={[styles.option, { borderBottomColor: colors.border }]}
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityLabel={label}
      accessibilityState={multi ? { checked: selected } : { selected, checked: selected }}
    >
      <Text style={[styles.optionText, { color: colors.text }]}>{label}</Text>
      {selected ? <Ionicons name="checkmark" size={22} color={colors.tabActive} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: BACKDROP, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '90%',
    paddingVertical: 20,
    borderRadius: DIALOG_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 20, fontWeight: '600' },
  cardTitle: { paddingHorizontal: 20, marginBottom: 12 },
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { paddingHorizontal: 20, gap: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 12 },
  buttons: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 20 },
  button: { flex: 1 },
  sheetBackdrop: { flex: 1, backgroundColor: BACKDROP, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: DIALOG_RADIUS,
    borderTopRightRadius: DIALOG_RADIUS,
    borderCurve: 'continuous',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 8,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetTitle: { flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: { flexShrink: 1, fontSize: 16 },
});
