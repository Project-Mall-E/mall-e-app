import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ExploreScreen from './ExploreScreen';
import { Providers, makeProduct } from '../testUtils';

let mockFocused = true;
let mockProducts: unknown[] = [];
let mockLoading = false;
let mockFailed = false;
const mockUseExplore = jest.fn();
const mockRefresh = jest.fn();
const mockLoadMore = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
jest.mock('../hooks/useExploreProducts', () => ({
  useExploreProducts: (stores: string[]) => {
    mockUseExplore(stores);
    return { products: mockProducts, loading: mockLoading, failed: mockFailed, refreshing: false, loadMore: mockLoadMore, refresh: mockRefresh };
  },
}));
jest.mock('../components/FilterModal', () => {
  const { Text } = jest.requireActual('react-native');
  return function MockFilterModal({ onStoresChange }: { onStoresChange: (s: string[]) => void }) {
    return <Text onPress={() => onStoresChange(['AmericanEagle'])}>pick-store</Text>;
  };
});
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

describe('ExploreScreen feed', () => {
  beforeEach(() => {
    mockFocused = true;
    mockLoading = false;
    mockProducts = [makeProduct(1), makeProduct(2)];
    jest.clearAllMocks();
  });

  it('gives the selected stores to the feed, which loads them from the database', async () => {
    await renderExplore();
    expect(mockUseExplore).toHaveBeenLastCalledWith([]);
    await fireEvent.press(screen.getByText('pick-store'));
    expect(mockUseExplore).toHaveBeenLastCalledWith(['AmericanEagle']);
  });

  it('loads more at the end of the list and clears the filter on refresh', async () => {
    await renderExplore();
    await fireEvent.press(screen.getByText('pick-store'));
    await fireEvent(screen.getByTestId('explore-feed-container'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 720 } },
    });
    const list = screen.getByTestId('explore-feed');
    await fireEvent(list, 'endReached');
    expect(mockLoadMore).toHaveBeenCalled();
    await act(async () => list.props.refreshControl.props.onRefresh());
    expect(mockRefresh).toHaveBeenCalled();
    expect(mockUseExplore).toHaveBeenLastCalledWith([]);
  });

  it('shows the loader, not a blank screen, while the first products load', async () => {
    mockProducts = [];
    mockLoading = true;
    await renderExplore();
    expect(screen.getByLabelText('Loading Mall-E')).toBeTruthy();
  });
});

describe('ExploreScreen with no products', () => {
  beforeEach(() => {
    mockLoading = false;
    mockFailed = false;
    mockProducts = [];
    jest.clearAllMocks();
  });

  it('says the load failed and loads again on Retry', async () => {
    mockFailed = true;
    await renderExplore();
    expect(screen.getByText('Could not load Explore')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('says the filter has no matches and clears it', async () => {
    await renderExplore();
    await fireEvent.press(screen.getByText('pick-store'));
    expect(screen.getByText('No products match this filter')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filter' }));
    expect(mockUseExplore).toHaveBeenLastCalledWith([]);
    expect(screen.queryByText('No products match this filter')).toBeNull();
  });

  it('offers a refresh when there is no filter and no product', async () => {
    await renderExplore();
    expect(screen.getByText('No products yet')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
    expect(mockRefresh).toHaveBeenCalled();
  });
});
