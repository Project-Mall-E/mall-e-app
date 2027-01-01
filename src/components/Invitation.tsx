// A quiet invitation to create an account, inside the page. It never covers anything.
import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { useAccountRequest, type AccountAction, type Invitation as Place } from '../context/AccountRequestContext';
import { useTheme } from '../context/ThemeContext';

type Props = {
  place: Place;
  text: string;
  action: AccountAction;
  style?: StyleProp<ViewStyle>;
};

export default function Invitation({ place, text, action, style }: Props) {
  const { colors } = useTheme();
  const { closed, closeInvitation, ask } = useAccountRequest();

  if (closed.has(place)) return null;

  return (
    <View style={[styles.box, { backgroundColor: colors.accentMuted }, style]}>
      <Pressable style={styles.message} onPress={() => ask(action)} accessibilityRole="button" accessibilityLabel={text}>
        <Text style={[styles.text, { color: colors.text }]}>{text}</Text>
        <Text style={[styles.link, { color: colors.tabActive }]}>Create account</Text>
      </Pressable>
      <Pressable
        onPress={() => closeInvitation(place)}
        style={styles.close}
        accessibilityRole="button"
        accessibilityLabel="Close invitation"
      >
        <Ionicons name="close" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: 8, borderCurve: 'continuous', paddingLeft: 12 },
  message: { flex: 1, minHeight: 48, justifyContent: 'center', paddingVertical: 12, gap: 4 },
  text: { fontSize: 14, lineHeight: 20 },
  link: { fontSize: 14, fontWeight: '600' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
