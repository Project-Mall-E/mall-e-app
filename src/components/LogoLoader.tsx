// The Mall-E "m" as a loading indicator: it squashes softly and bounces.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { LogoArtwork, logoWidth } from './Logo';

const HEIGHT = 56;
const LABEL = 'Loading Mall-E';
/** One squash, hop and landing, with a short rest. */
export const BOUNCE_MS = 1400;
/** The bottom middle of the mark, so that a squash stays on the ground. */
export const PIVOT: [number, number, number] = [logoWidth('mark', HEIGHT) / 2, HEIGHT, 0];

/** Points of the bounce: when, how high above the ground, and the width and height scale. */
const KEYS = [
  { at: 0, lift: 0, x: 1, y: 1 },
  { at: 0.18, lift: 0, x: 1.08, y: 0.9 },
  { at: 0.45, lift: 16, x: 0.96, y: 1.05 },
  { at: 0.7, lift: 0, x: 1.06, y: 0.93 },
  { at: 0.86, lift: 0, x: 1, y: 1 },
  { at: 1, lift: 0, x: 1, y: 1 },
];

// The native driver cannot ease between keyframes, so sample an eased curve.
const STEPS = 50;
const PHASES = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
const sample = (value: (key: (typeof KEYS)[number]) => number) =>
  PHASES.map((phase) => {
    const next = KEYS.findIndex((key, i) => i > 0 && phase <= key.at);
    const from = KEYS[next - 1];
    const to = KEYS[next];
    const t = (phase - from.at) / (to.at - from.at);
    const eased = t * t * (3 - 2 * t);
    return value(from) + (value(to) - value(from)) * eased;
  });
const TRANSLATE_Y = sample((key) => -key.lift);
const SCALE_X = sample((key) => key.x);
const SCALE_Y = sample((key) => key.y);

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
      // With no answer the mark stays still, which is the safe choice.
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

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(LABEL);
  }, []);

  useEffect(() => {
    if (reduceMotion !== false) return;

    const bounce = Animated.loop(
      Animated.timing(phase, { toValue: 1, duration: BOUNCE_MS, easing: Easing.linear, useNativeDriver: true }),
    );
    bounce.start();

    return () => {
      bounce.stop();
      phase.setValue(0);
    };
  }, [reduceMotion, phase]);

  const along = (outputRange: number[]) => phase.interpolate({ inputRange: PHASES, outputRange });
  const transform = [{ translateY: along(TRANSLATE_Y) }, { scaleX: along(SCALE_X) }, { scaleY: along(SCALE_Y) }];

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={LABEL}>
      <Animated.View style={[styles.ground, { transform }]}>
        <LogoArtwork variant="mark" height={HEIGHT} color={colors.primary} />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  ground: { transformOrigin: PIVOT },
});

export default LogoLoader;
