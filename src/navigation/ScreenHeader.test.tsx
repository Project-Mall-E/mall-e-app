import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import ScreenHeader from './ScreenHeader';
import { Providers } from '../testUtils';

describe('ScreenHeader', () => {
  it('shows the title as a header', async () => {
    await render(<ScreenHeader title="Search" />, { wrapper: Providers });
    expect(screen.getByRole('header')).toHaveTextContent('Search');
  });

  it('shows the right-hand control when given', async () => {
    await render(<ScreenHeader title="Profile" right={<Text>menu</Text>} />, { wrapper: Providers });
    expect(screen.getByText('menu')).toBeTruthy();
  });
});
