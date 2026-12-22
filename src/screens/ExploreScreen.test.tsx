import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ExploreScreen from './ExploreScreen';
import { Providers, makeProduct } from '../testUtils';

let mockFocused = true;
let mockProducts: unknown[] = [];

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
jest.mock('../hooks/useProducts', () => ({ useProducts: () => ({ products: mockProducts }) }));
jest.mock('../components/FilterModal', () => () => null);
jest.mock('expo-status-bar', () => {
  const { Text } = jest.requireActual('react-native');
  return { StatusBar: ({ style }: { style: string }) => <Text>status-bar-{style}</Text> };
});

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderExplore = () =>
  render(<ExploreScreen />, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <Providers>{children}</Providers>
      </SafeAreaProvider>
    ),
  });

describe('ExploreScreen status bar', () => {
  beforeEach(() => {
    mockFocused = true;
    mockProducts = [makeProduct(1), makeProduct(2)];
  });

  it('asks for light icons over the shaded photo', async () => {
    await renderExplore();
    expect(screen.getByText('status-bar-light')).toBeTruthy();
    // One shade for the whole feed: a shade per card would scroll away with the card.
    expect(screen.getAllByTestId('feed-status-bar-shade')).toHaveLength(1);
    expect(screen.getByTestId('feed-status-bar-shade')).toHaveStyle({ top: 0, height: 48 });
  });

  it('leaves the icons alone when another screen is on show', async () => {
    mockFocused = false;
    await renderExplore();
    expect(screen.queryByText('status-bar-light')).toBeNull();
  });

  it('leaves the icons alone when there is no photo', async () => {
    mockProducts = [];
    await renderExplore();
    expect(screen.queryByText('status-bar-light')).toBeNull();
  });
});
