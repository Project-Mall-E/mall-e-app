import React from 'react';
import { Alert, Linking } from 'react-native';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ProductDetailScreen from './ProductDetailScreen';
import { Providers, makeProduct } from '../testUtils';

const mockProduct = { ...makeProduct(1), price: '$70', original_price: '$100', on_sale: true };

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { product: mockProduct } }),
}));
jest.mock('../components/AddToListSheet', () => {
  const { Text } = jest.requireActual('react-native');
  const Sheet = ({ visible }: { visible: boolean }) => (visible ? <Text>LIST SHEET</Text> : null);
  return { __esModule: true, default: Sheet };
});
// Stands in for the request that a signed-out user made before signing in.
const mockSetListSheetFor = jest.fn();
let mockListSheetFor: string | null = null;
jest.mock('../context/AccountRequestContext', () => ({
  AccountRequestProvider: ({ children }: { children: unknown }) => children,
  useAccountRequest: () => ({ listSheetFor: mockListSheetFor, setListSheetFor: mockSetListSheetFor }),
}));

type SizeRead = { data: unknown; error: { message: string } | null };
const mockRead = jest.fn<Promise<SizeRead>, [string, string]>();
type CountAnswer = { error: { message: string } | null };
const mockCount = jest.fn<Promise<CountAnswer>, [string, unknown]>();
jest.mock('../lib/supabase', () => ({
  anonymousSupabase: { rpc: (name: string, args: unknown) => mockCount(name, args) },
  supabase: {
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (_column: string, link: string) => ({ maybeSingle: () => mockRead(`${table}:${columns}`, link) }),
      }),
    }),
  },
}));

const mockSavedSizes = jest.fn((): { system: string; value: string }[] => []);
jest.mock('../hooks/useSavedSizes', () => ({ useSavedSizes: () => mockSavedSizes() }));

const size = (label: string, value: string, in_stock: boolean | null) =>
  ({ label, system: 'letter', value, in_stock });
const found = (sizes: unknown[], size_ranges: string[] = []): SizeRead =>
  ({ data: { sizes, size_ranges }, error: null });

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderScreen = () =>
  render(<ProductDetailScreen />, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <Providers>{children}</Providers>
      </SafeAreaProvider>
    ),
  });

describe('ProductDetailScreen', () => {
  // Linking comes mocked by the preset, so its calls carry over unless cleared.
  beforeEach(() => {
    jest.clearAllMocks();
    mockRead.mockResolvedValue({ data: null, error: null });
    mockSavedSizes.mockReturnValue([]);
    mockCount.mockResolvedValue({ error: null });
    mockListSheetFor = null;
  });

  it('opens the list sheet that was asked for before sign-in, once', async () => {
    mockListSheetFor = mockProduct.item_link;
    await renderScreen();
    expect(screen.getByText('LIST SHEET')).toBeTruthy();
    expect(mockSetListSheetFor.mock.calls).toEqual([[null]]);
  });

  it('keeps the list sheet closed for a request about another product', async () => {
    mockListSheetFor = 'https://example.test/item/other';
    await renderScreen();
    expect(screen.queryByText('LIST SHEET')).toBeNull();
  });

  const spokenSizes = () => screen.getAllByLabelText(/^Size /).map(node => node.props.accessibilityLabel);

  it('reads the sizes of this product and shows them in order with its ranges', async () => {
    mockRead.mockResolvedValue(found(
      [size('Large', 'L', true), size('XS', 'XS', null), size('Medium', 'M', false)],
      ['plus', 'tall'],
    ));
    await renderScreen();
    expect(await screen.findByText('Sizes: Plus, Tall')).toBeTruthy();
    expect(spokenSizes()).toEqual(['Size XS', 'Size Medium, sold out', 'Size Large']);
    expect(mockRead.mock.calls).toEqual([['products:sizes, size_ranges', mockProduct.item_link]]);
    expect(screen.queryByText(/See sizes at/)).toBeNull();
    expect(screen.queryByText(/Your size/)).toBeNull();
  });

  it('marks a saved size that is in stock, and not one that is sold out or not known', async () => {
    mockSavedSizes.mockReturnValue([
      { system: 'letter', value: 'S' },
      { system: 'letter', value: 'M' },
      { system: 'letter', value: 'L' },
    ]);
    mockRead.mockResolvedValue(found([size('S', 'S', true), size('M', 'M', false), size('L', 'L', null)]));
    await renderScreen();
    expect(await screen.findByText('S · Your size')).toBeTruthy();
    expect(spokenSizes()).toEqual(['Size S, your size', 'Size M, sold out', 'Size L']);
    expect(screen.getAllByText(/Your size/)).toHaveLength(1);
  });

  it.each([
    ['no size data', found([])],
    ['a product that is not in the catalog', { data: null, error: null }],
  ])('names the store for %s, without saying a size is not available', async (_case, result) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockRead.mockResolvedValue(result);
    await renderScreen();
    expect(await screen.findByText('See sizes at Store1')).toBeTruthy();
    expect(screen.queryAllByLabelText(/^Size /)).toEqual([]);
    expect(screen.queryByText(/sold out|unavailable|not available/i)).toBeNull();
  });

  it('says the sizes could not load, and reads them again on Retry', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockRead.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    mockRead.mockResolvedValue(found([size('S', 'S', true)]));
    await renderScreen();
    expect(await screen.findByText('Could not load sizes.')).toBeTruthy();
    expect(screen.queryByText(/See sizes at/)).toBeNull();
    expect(screen.getByText('Shop now')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Retry loading sizes'));
    expect(await screen.findByLabelText('Size S')).toBeTruthy();
    expect(screen.queryByText('Could not load sizes.')).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(2);
  });

  it('survives a request that throws', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockRead.mockRejectedValue(new Error('network'));
    await renderScreen();
    await waitFor(() => expect(logged).toHaveBeenCalledWith('Could not read the sizes:', expect.any(Error)));
    expect(screen.getByText('Could not load sizes.')).toBeTruthy();
  });

  it('shows the page while the sizes load', async () => {
    mockRead.mockReturnValue(new Promise(() => {}));
    await renderScreen();
    expect(screen.getByText('Shop now')).toBeTruthy();
    expect(screen.getByText('Sizes')).toBeTruthy();
    expect(screen.queryByText('See sizes at Store1')).toBeNull();
  });

  it('does not show the last product\'s sizes while the next one loads', async () => {
    mockRead.mockResolvedValue(found([size('S', 'S', true)], ['plus']));
    const view = await renderScreen();
    expect(await screen.findByText('Sizes: Plus')).toBeTruthy();
    const stored = mockProduct.item_link;
    mockProduct.item_link = 'https://example.test/item/next';
    mockRead.mockReturnValue(new Promise(() => {}));
    await view.rerender(<ProductDetailScreen />);
    mockProduct.item_link = stored;
    expect(screen.queryByText('Sizes: Plus')).toBeNull();
    expect(screen.queryAllByLabelText(/^Size /)).toEqual([]);
  });

  it('opens a product that was saved before sizes were added', async () => {
    const stored = { ...mockProduct };
    delete (mockProduct as Partial<typeof mockProduct>).item_image_links;
    delete (mockProduct as Partial<typeof mockProduct>).original_price;
    delete (mockProduct as Partial<typeof mockProduct>).on_sale;
    await renderScreen();
    expect(await screen.findByText('See sizes at Store1')).toBeTruthy();
    expect(screen.getByText(stored.item_name)).toBeTruthy();
    Object.assign(mockProduct, stored);
  });

  it('loads two gallery photos at first and one more after a sideways swipe', async () => {
    const stored = mockProduct.item_image_links;
    mockProduct.item_image_links = Array.from({ length: 10 }, (_, i) => `https://a.test/${i}.png`);
    await renderScreen();
    const list = screen.getByTestId('detail-gallery');
    await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 750, height: 938 } } });
    await fireEvent(list, 'contentSizeChange', 7500, 938);
    // Each page draws the photo twice: once sharp and once blurred behind it.
    const loaded = () => [...new Set(screen.container
      .queryAll(node => node.type === 'ViewManagerAdapter_ExpoImage')
      .map(node => node.props.source[0].uri as string))].sort();
    expect(loaded()).toEqual(['https://a.test/0.png', 'https://a.test/1.png']);

    await fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 750, y: 0 },
        contentSize: { width: 7500, height: 938 },
        layoutMeasurement: { width: 750, height: 938 },
      },
    });
    await waitFor(() => expect(loaded()).toEqual(
      ['https://a.test/0.png', 'https://a.test/1.png', 'https://a.test/2.png'],
    ));
    mockProduct.item_image_links = stored;
  });

  it('has one button that opens the store', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderScreen();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    await fireEvent.press(screen.getByText('Shop now'));
    expect(openURL.mock.calls).toEqual([[mockProduct.item_link]]);
  });

  const counted = [['count_shop_now_tap', { item_link: mockProduct.item_link }]];

  it('counts one tap for the product once the store page is open', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    let opened = () => {};
    jest.spyOn(Linking, 'openURL').mockReturnValue(new Promise<void>(resolve => { opened = resolve; }));
    await renderScreen();
    // The press ends only when the handler does, so it is awaited after the page opens.
    const press = fireEvent.press(screen.getByText('Shop now'));
    await waitFor(() => expect(Linking.openURL).toHaveBeenCalled());
    expect(mockCount).not.toHaveBeenCalled();
    opened();
    await press;
    await waitFor(() => expect(mockCount.mock.calls).toEqual(counted));
  });

  it('opens the store page again while a count has no answer', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockCount.mockReturnValue(new Promise<CountAnswer>(() => {}));
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    await fireEvent.press(screen.getByText('Shop now'));
    expect(openURL).toHaveBeenCalledTimes(2);
    expect(mockCount.mock.calls).toEqual([...counted, ...counted]);
  });

  it.each([
    ['the database refuses it', () => mockCount.mockResolvedValue({ error: { message: 'refused' } })],
    ['there is no network', () => mockCount.mockRejectedValue(new TypeError('Network request failed'))],
  ])('reports a failed count without telling the user when %s', async (_case, fail) => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    fail();
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    await waitFor(() => expect(logged).toHaveBeenCalledWith('Error counting a Shop now tap:', expect.anything()));
    expect(alert).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it('tells the user when the link cannot open', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    expect(alert.mock.calls).toEqual([['Error', 'Failed to open link']]);
    expect(openURL).not.toHaveBeenCalled();
    expect(mockCount).not.toHaveBeenCalled();
  });

  it('tells the user when opening the link fails', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    expect(alert.mock.calls).toEqual([['Error', 'Failed to open link']]);
    expect(mockCount).not.toHaveBeenCalled();
  });

  it.each([
    'intent://scan/#Intent;end',
    'tel:+15550100',
    'javascript:alert(1)',
    'http://example.test/item/1',
  ])('refuses %s without asking the system to open it', async (link) => {
    const stored = mockProduct.item_link;
    mockProduct.item_link = link;
    const canOpenURL = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    mockProduct.item_link = stored;
    expect(alert.mock.calls).toEqual([['Error', 'Failed to open link']]);
    expect(canOpenURL).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
    expect(mockCount).not.toHaveBeenCalled();
  });

  it('keeps Favorite and Add to list, and shows both prices', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Add to list')).toBeTruthy();
    expect(screen.getByLabelText('Price $70, original price $100')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Save to favorites'));
    expect(await screen.findByLabelText('Remove from favorites')).toBeTruthy();
  });
});

describe('ProductDetailScreen saved price', () => {
  const original = { ...mockProduct };
  beforeEach(() => mockRead.mockResolvedValue({ data: null, error: null }));
  afterEach(() => {
    delete (mockProduct as { saved_price?: string }).saved_price;
    Object.assign(mockProduct, original);
  });

  it('shows the saved price, the current price and the drop', async () => {
    Object.assign(mockProduct, { saved_price: '$90' });
    await renderScreen();
    expect(screen.getByText('$70')).toBeTruthy();
    expect(screen.getByText('Price when saved: $90')).toBeTruthy();
    expect(screen.getByText('Price dropped')).toBeTruthy();
  });

  it('shows the saved price with no drop when the price is higher', async () => {
    Object.assign(mockProduct, { saved_price: '$60' });
    await renderScreen();
    expect(screen.getByText('Price when saved: $60')).toBeTruthy();
    expect(screen.queryByText('Price dropped')).toBeNull();
  });

  it('shows neither for a product that was not opened from the saved items', async () => {
    await renderScreen();
    expect(screen.queryByText(/Price when saved/)).toBeNull();
    expect(screen.queryByText('Price dropped')).toBeNull();
  });
});
