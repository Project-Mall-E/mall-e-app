// The Mall-E bag as a loading indicator: it swings from its handle and winks.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { LogoMark } from './Logo';

const SIZE = 80;
const LABEL = 'Loading Mall-E';
/** One full swing, to one side and the other and back. */
export const SWING_MS = 1600;
const MAX_ANGLE = 12;
/** The top of the handle in the mark's 64-unit view box. */
// Numbers, not a string: the native string parser reads a decimal such as "14.06%" wrongly.
export const PIVOT = [SIZE / 2, (SIZE * 9) / 64, 0];

/** The first wink comes early, because the loading screen is often short. */
export const FIRST_WINK_MS = 800;
export const WINK_MS = 250;
export const WINK_EVERY_MS = SWING_MS * 2;

// The native driver cannot run a sine easing over a whole loop, so sample the wave.
const STEPS = 32;
const PHASES = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
const ANGLES = PHASES.map((phase) => `${(MAX_ANGLE * Math.sin(2 * Math.PI * phase)).toFixed(2)}deg`);

/** `null` until the device has answered, so nothing moves before we know it may. */
function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    // A change event is newer than the answer to the first question, so it wins.
    let answerIsStale = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      answerIsStale = true;
      setReduceMotion(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (!answerIsStale) setReduceMotion(enabled);
      },
      // With no answer the bag stays still, which is the safe choice.
      () => undefined,
    );
    return () => {
      answerIsStale = true;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

const LogoLoader = () => {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const phase = useRef(new Animated.Value(0)).current;
  const [winking, setWinking] = useState(false);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(LABEL);
  }, []);

  useEffect(() => {
    if (reduceMotion !== false) return;

    const swing = Animated.loop(
      Animated.timing(phase, { toValue: 1, duration: SWING_MS, easing: Easing.linear, useNativeDriver: true }),
    );
    swing.start();

    let timer: ReturnType<typeof setTimeout>;
    const winkAfter = (delay: number) => {
      timer = setTimeout(() => {
        setWinking(true);
        timer = setTimeout(() => {
          setWinking(false);
          winkAfter(WINK_EVERY_MS - WINK_MS);
        }, WINK_MS);
      }, delay);
    };
    winkAfter(FIRST_WINK_MS);

    return () => {
      swing.stop();
      clearTimeout(timer);
      phase.setValue(0);
      setWinking(false);
    };
  }, [reduceMotion, phase]);

  const rotate = phase.interpolate({ inputRange: PHASES, outputRange: ANGLES });

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={LABEL}>
      <Animated.View style={[styles.pivot, { transform: [{ rotate }] }]}>
        <LogoMark size={SIZE} color={colors.tabActive} faceColor={colors.primaryText} winking={winking} />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  pivot: { transformOrigin: PIVOT },
});

export default LogoLoader;
