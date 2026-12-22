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
}

/** A 44 pt touch area in the photo's top right corner. The circle is white in both modes. */
export function PhotoButton({ icon, label, onPress, color = lightColors.text }: PhotoButtonProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.touch} onPress={onPress}>
      <View style={styles.circle}>
        <Ionicons name={icon} size={17} color={color} />
      </View>
    </Pressable>
  );
}

interface HeartButtonProps {
  favorite: boolean;
  onPress: () => void;
  saveLabel?: string;
}

export default function HeartButton({ favorite, onPress, saveLabel = 'Save to favorites' }: HeartButtonProps) {
  return (
    <PhotoButton
      icon={favorite ? 'heart' : 'heart-outline'}
      label={favorite ? 'Remove from favorites' : saveLabel}
      // The circle is white in both modes, so the heart takes the light palette.
      color={favorite ? lightColors.primary : lightColors.text}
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
});
