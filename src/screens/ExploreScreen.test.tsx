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
const mockRetryMore = jest.fn();
let mockMoreFailed = false;
let mockShopping: { shoppingFor: string[]; sizePreferences: object | null } = { shoppingFor: [], sizePreferences: null };
const mockFit = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
jest.mock('../hooks/useExploreProducts', () => ({
  useExploreProducts: (stores: string[], fit: unknown) => {
    mockUseExplore(stores);
    mockFit(fit);
    return { products: mockProducts, loading: mockLoading, failed: mockFailed, refreshing: false, loadMore: mockLoadMore, loadingMore: false, moreFailed: mockMoreFailed, retryMore: mockRetryMore, refresh: mockRefresh };
  },
}));
jest.mock('../hooks/useShoppingProfile', () => ({ useShoppingProfile: () => mockShopping }));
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

  it('ends the feed with a message and Retry when the next page failed', async () => {
    mockMoreFailed = true;
    await renderExplore();
    await fireEvent(screen.getByTestId('explore-feed-container'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 720 } },
    });
    expect(screen.getByText(/Could not load more products/)).toBeTruthy();
    expect(screen.getByTestId('explore-feed').props.data).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRetryMore).toHaveBeenCalledTimes(1);
    mockMoreFailed = false;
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

describe('ExploreScreen with a shopping profile', () => {
  const plus = { womens: { ranges: ['plus'], tops: ['letter:1x'] } };
  const known = Array.from({ length: 20 }, (_, i) => makeProduct(i + 1));

  beforeEach(() => {
    mockLoading = false;
    mockFailed = false;
    mockProducts = known;
    mockShopping = { shoppingFor: ['womens'], sizePreferences: plus };
    jest.clearAllMocks();
  });
  afterAll(() => {
    mockShopping = { shoppingFor: [], sizePreferences: null };
  });

  it('gives the saved sizes to the feed, shows all sizes on a tap, and resets', async () => {
    await renderExplore();
    expect(mockFit).toHaveBeenLastCalledWith(
      expect.objectContaining({ sections: ['womens'], sizeRanges: ['plus'], allSizes: false }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Your sizes, tap to show all sizes' }));
    expect(mockFit).toHaveBeenLastCalledWith(expect.objectContaining({ allSizes: true }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reset to my profile' }));
    expect(mockFit).toHaveBeenLastCalledWith(expect.objectContaining({ allSizes: false }));
  });

  it('shows no chip and gives no filter for an empty profile', async () => {
    mockShopping = { shoppingFor: [], sizePreferences: null };
    await renderExplore();
    expect(mockFit).toHaveBeenLastCalledWith(null);
    expect(screen.queryByTestId('explore-profile-chip')).toBeNull();
  });

  it('names the sections when no size is saved, and drops them on a tap', async () => {
    mockShopping = { shoppingFor: ['womens', 'girls'], sizePreferences: null };
    await renderExplore();
    await fireEvent.press(screen.getByRole('button', { name: "Women's, Girls, tap to show everything" }));
    expect(mockFit).toHaveBeenLastCalledWith(null);
  });

  it('says when few products match and offers all sizes', async () => {
    mockProducts = [makeProduct(1), { ...makeProduct(2), match_level: 1 }];
    await renderExplore();
    expect(screen.getByText('Only 1 product is known to come in your sizes.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all sizes' }));
    expect(mockFit).toHaveBeenLastCalledWith(expect.objectContaining({ allSizes: true }));
    expect(screen.queryByTestId('few-matches-notice')).toBeNull();
  });

  it('gives a reason and all sizes when nothing matches', async () => {
    mockProducts = [];
    await renderExplore();
    expect(screen.getByText('No products match your sizes')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all sizes' }));
    expect(mockFit).toHaveBeenLastCalledWith(expect.objectContaining({ allSizes: true }));
  });
});
