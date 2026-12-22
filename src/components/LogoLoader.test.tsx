import React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import LogoLoader, { FIRST_WINK_MS, PIVOT, WINK_EVERY_MS, WINK_MS } from './LogoLoader';
import { ThemeProvider } from '../context/ThemeContext';

const swing = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
const removeListener = jest.fn();

const setReduceMotion = (enabled: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
const renderLoader = () => render(<LogoLoader />, { wrapper: ThemeProvider });
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

describe('LogoLoader', () => {
  let loop: jest.SpyInstance;
  let announce: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    loop = jest.spyOn(Animated, 'loop').mockReturnValue(swing);
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockReturnValue({ remove: removeListener } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('tells screen readers the app is loading', async () => {
    setReduceMotion(false);
    await renderLoader();
    expect(screen.getByLabelText('Loading Mall-E')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Loading Mall-E');
  });

  it('hangs from the top of its handle, centered', () => {
    // 80 px mark: the handle arc tops out 9 of 64 units down, half way across.
    expect(PIVOT).toEqual([40, 11.25, 0]);
  });

  it('swings, and winks again after every two swings', async () => {
    setReduceMotion(false);
    await renderLoader();
    expect(swing.start).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('logo-eye-wink')).toBeNull();
    await advance(FIRST_WINK_MS);
    expect(screen.getByTestId('logo-eye-wink')).toBeTruthy();
    await advance(WINK_MS);
    expect(screen.getByTestId('logo-eye-open')).toBeTruthy();
    await advance(WINK_EVERY_MS - WINK_MS);
    expect(screen.getByTestId('logo-eye-wink')).toBeTruthy();
  });

  it('stays still with reduce motion on', async () => {
    setReduceMotion(true);
    await renderLoader();
    await advance(WINK_EVERY_MS * 2);
    expect(loop).not.toHaveBeenCalled();
    expect(screen.queryByTestId('logo-eye-wink')).toBeNull();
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

  it('stops the swing, the timers and the listener when removed mid-wink', async () => {
    setReduceMotion(false);
    await renderLoader();
    await advance(FIRST_WINK_MS);
    await screen.unmount();
    expect(swing.stop).toHaveBeenCalledTimes(1);
    expect(removeListener).toHaveBeenCalledTimes(1);
    // A wink timer that survived would fire and schedule the next one.
    const scheduled = jest.spyOn(global, 'setTimeout');
    await advance(WINK_EVERY_MS * 2);
    const delays = scheduled.mock.calls.map(([, delay]) => delay);
    expect(delays).not.toContain(WINK_MS);
    expect(delays).not.toContain(WINK_EVERY_MS - WINK_MS);
  });
});
