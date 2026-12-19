import React from 'react';
import { render, screen } from '@testing-library/react-native';
import Logo from './Logo';
import { Providers } from '../testUtils';

const renderLogo = (props: React.ComponentProps<typeof Logo> = {}) =>
  render(<Logo {...props} />, { wrapper: Providers });

describe('Logo', () => {
  it('is announced to screen readers as "Mall-E"', async () => {
    await renderLogo();
    expect(screen.getByLabelText('Mall-E')).toBeTruthy();
  });

  it('shows the name in the wordmark and not in the mark', async () => {
    await renderLogo({ variant: 'wordmark' });
    expect(screen.getByText('Mall-E')).toBeTruthy();
    await screen.unmount();
    await renderLogo({ variant: 'mark' });
    expect(screen.queryByText('Mall-E')).toBeNull();
    expect(screen.getByLabelText('Mall-E')).toBeTruthy();
  });

  it('shows BETA only when asked', async () => {
    await renderLogo({ beta: true });
    expect(screen.getByText('BETA')).toBeTruthy();
    await screen.unmount();
    await renderLogo();
    expect(screen.queryByText('BETA')).toBeNull();
  });
});
