import React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import LogoLoader, { BOUNCE_MS, PIVOT } from './LogoLoader';
import { ThemeProvider } from '../context/ThemeContext';

const bounce = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
const removeListener = jest.fn();

const setReduceMotion = (enabled: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
const renderLoader = () => render(<LogoLoader />, { wrapper: ThemeProvider });

describe('LogoLoader', () => {
  let loop: jest.SpyInstance;
  let announce: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    loop = jest.spyOn(Animated, 'loop').mockReturnValue(bounce);
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockReturnValue({ remove: removeListener } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('tells screen readers the app is loading', async () => {
    setReduceMotion(false);
    await renderLoader();
    expect(screen.getByLabelText('Loading Mall-E')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Loading Mall-E');
  });

  it('squashes onto its bottom edge, centered', () => {
    // 56 px high mark of a 100 by 50.9 drawing.
    expect(PIVOT[0]).toBeCloseTo(55.01, 2);
    expect(PIVOT.slice(1)).toEqual([56, 0]);
  });

  it('bounces in a loop', async () => {
    setReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    await renderLoader();
    expect(bounce.start).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: BOUNCE_MS, useNativeDriver: true }));
  });

  it('stays still with reduce motion on', async () => {
    setReduceMotion(true);
    await renderLoader();
    expect(loop).not.toHaveBeenCalled();
    expect(bounce.start).not.toHaveBeenCalled();
  });

  it('keeps a change to reduce motion that arrives before the first answer', async () => {
    let answer: (enabled: boolean) => void = () => undefined;
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    await renderLoader();
    const onChange = jest.mocked(AccessibilityInfo.addEventListener).mock.calls[0][1] as unknown as (enabled: boolean) => void;
    await act(async () => onChange(true));
    await act(async () => answer(false));
    expect(loop).not.toHaveBeenCalled();
  });

  it('stops the bounce and the listener when removed', async () => {
    setReduceMotion(false);
    await renderLoader();
    await screen.unmount();
    expect(bounce.stop).toHaveBeenCalledTimes(1);
    expect(removeListener).toHaveBeenCalledTimes(1);
  });
});
