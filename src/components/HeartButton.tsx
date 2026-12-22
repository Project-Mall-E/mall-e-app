// The round white button on a product photo: the save heart, and the remove control in edit mode.
import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { lightColors } from '../context/ThemeContext';

interface PhotoButtonProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string | undefined;
  onPress: () => void;
  color?: string;
  /** A dark see-through circle, for a white icon on a full-screen photo. */
  dark?: boolean;
}

/** A 44 pt touch area in the photo's top right corner. The circle is white unless `dark`. */
export function PhotoButton({ icon, label, onPress, color = lightColors.text, dark = false }: PhotoButtonProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.touch} onPress={onPress}>
      <View style={[styles.circle, dark && styles.darkCircle]}>
        <Ionicons name={icon} size={17} color={color} />
      </View>
    </Pressable>
  );
}

interface HeartButtonProps {
  favorite: boolean;
  onPress: () => void;
  saveLabel?: string;
  /** On Explore the unsaved heart is white on a dark circle; a saved one looks as everywhere. */
  onPhoto?: boolean;
}

export default function HeartButton({ favorite, onPress, saveLabel = 'Save to favorites', onPhoto = false }: HeartButtonProps) {
  return (
    <PhotoButton
      icon={favorite ? 'heart' : 'heart-outline'}
      label={favorite ? 'Remove from favorites' : saveLabel}
      // A white circle takes the light palette in both modes.
      color={favorite ? lightColors.primary : onPhoto ? '#FFFFFF' : lightColors.text}
      dark={onPhoto ? !favorite : false}
      onPress={onPress}
    />
  );
}

const TOUCH = 44;
const CIRCLE = 30;

const styles = StyleSheet.create({
  touch: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkCircle: { backgroundColor: 'rgba(0,0,0,0.55)' },
});
