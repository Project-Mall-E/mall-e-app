import React from 'react';
import { processColor, useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import Logo, { logoWidth } from './Logo';
import { Providers } from '../testUtils';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn() }));

const renderLogo = (props: React.ComponentProps<typeof Logo> = {}) =>
  render(<Logo {...props} />, { wrapper: Providers });

describe('Logo', () => {
  it.each([
    ['wordmark', 'light', '#5B16EB'],
    ['wordmark', 'dark', '#B9A2FF'],
    ['mark', 'light', '#5B16EB'],
    ['mark', 'dark', '#B9A2FF'],
  ] as const)('draws the %s in %s mode in %s, with see-through openings', async (variant, scheme, color) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await renderLogo({ variant });
    expect(screen.getByLabelText('Mall-E')).toBeTruthy();
    const shape = screen.getByTestId(`logo-${variant}-shape`, { includeHiddenElements: true });
    expect(shape.props.fill).toEqual({ type: 0, payload: processColor(color) });
    // react-native-svg passes even-odd to the native view as 0.
    expect(shape.props.fillRule).toBe(0);
  });

  it('keeps the proportions of each drawing', () => {
    expect(logoWidth('wordmark', 72.5)).toBe(354);
    expect(logoWidth('mark', 50.9)).toBe(100);
  });
});
