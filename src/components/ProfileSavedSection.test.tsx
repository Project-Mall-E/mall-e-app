import React from 'react';
import { BackHandler, Pressable, Text } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ProfileSavedSection from './ProfileSavedSection';
import { Providers, TEST_USER_ID, makeProduct, waitForSave } from '../testUtils';
import { useUser } from '../context/UserContext';
import { Product } from '../types';

const mockNavigate = jest.fn();
let mockFocused = true;
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect: () => void | (() => void)) => {
      const focused = mockFocused;
      useEffect(() => (focused ? effect() : undefined), [effect, focused]);
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const KEY = `@mall_e_user_data:${TEST_USER_ID}`;
const first = makeProduct(1);
const second = makeProduct(2);
const createdAt = '2026-01-01T00:00:00.000Z';

const saved = async () => {
  await waitForSave();
  return JSON.parse((await AsyncStorage.getItem(KEY)) as string);
};

const openList = async () => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({
      subscribedStores: [],
      favorites: [first],
      lists: [
        { id: 'a', name: 'Summer', products: [first, second], createdAt },
        { id: 'b', name: 'Winter', products: [first], createdAt },
      ],
      favoritesNewestFirst: true,
    })
  );
  await render(<ProfileSavedSection contentTab="lists" />, { wrapper: Providers });
  await act(async () => {});
  await fireEvent.press(screen.getByText('Summer'));
};

const enterEditMode = () => fireEvent(screen.getByText(first.item_name), 'longPress');
const removeButtons = () => screen.queryAllByRole('button', { name: 'Remove from list' });

// Stands in for the Android Back button: the newest listener runs first, and true stops the rest.
const backHandlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
const pressBack = async () => {
  let handled = false;
  await act(async () => {
    handled = [...backHandlers].reverse().some(handler => handler({ type: 'hardwareBackPress', timeStamp: 0 }) === true);
  });
  return handled;
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockFocused = true;
  backHandlers.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => void backHandlers.splice(backHandlers.indexOf(handler), 1) };
  });
  await AsyncStorage.clear();
});

describe('ProfileSavedSection list view', () => {
  it('shows the remove control only after a long press', async () => {
    await openList();
    expect(removeButtons()).toHaveLength(0);
    await enterEditMode();
    expect(removeButtons()).toHaveLength(2);
  });

  it('removes one product from this list only and updates the count', async () => {
    await openList();
    expect(screen.getByText('2 items')).toBeTruthy();
    await enterEditMode();
    await fireEvent.press(removeButtons()[0]);

    expect(screen.getByText('1 item')).toBeTruthy();
    expect(screen.queryByText(first.item_name)).toBeNull();
    expect(screen.getByText(second.item_name)).toBeTruthy();
    const data = await saved();
    expect(data.lists[0].products).toEqual([second]);
    expect(data.lists[1].products).toEqual([first]);
    expect(data.favorites).toEqual([first]);
  });

  it('shows the empty state and ends edit mode after the last product', async () => {
    await openList();
    await enterEditMode();
    await fireEvent.press(removeButtons()[0]);
    await fireEvent.press(removeButtons()[0]);

    expect(screen.getByText('0 items')).toBeTruthy();
    expect(screen.getByText('This list is empty')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Done editing list' })).toBeNull();
  });

  it('does not open a product in edit mode, and Done leaves edit mode', async () => {
    await openList();
    await enterEditMode();
    await fireEvent.press(screen.getByText(second.item_name));
    expect(mockNavigate).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Done editing list' }));
    expect(removeButtons()).toHaveLength(0);
    await fireEvent.press(screen.getByText(second.item_name));
    expect(mockNavigate).toHaveBeenCalledWith('ProductDetail', { product: second });
  });

  it('starts out of edit mode when the list is opened again', async () => {
    await openList();
    await enterEditMode();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to lists' }));
    await fireEvent.press(screen.getByText('Summer'));
    expect(removeButtons()).toHaveLength(0);
  });
});

describe('ProfileSavedSection favorites', () => {
  /** Stands in for a heart on another screen, which adds or removes the same favorite. */
  function HeartElsewhere({ product }: { product: Product }) {
    const { toggleFavorite } = useUser();
    return (
      <Pressable onPress={() => toggleFavorite(product)}>
        <Text>{`Heart ${product.item_name}`}</Text>
      </Pressable>
    );
  }

  const openFavorites = async (favorites: Product[]) => {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({ subscribedStores: [], favorites, lists: [], favoritesNewestFirst: true })
    );
    await render(
      <>
        <ProfileSavedSection contentTab="favorites" />
        <HeartElsewhere product={first} />
      </>,
      { wrapper: Providers }
    );
    await act(async () => {});
  };

  // Favorite tiles show the photo only, so they are found by their spoken label.
  const tile = () => screen.getByRole('button', { name: new RegExp(`^(?!Remove).*${first.item_name}`) });
  const longPressFavorite = () => fireEvent(tile(), 'longPress');
  const removeFavoriteButtons = () =>
    screen.queryAllByRole('button', { name: /^Remove from favorites/ });
  const done = () => screen.queryByRole('button', { name: 'Done editing favorites' });
  const heartElsewhere = () => fireEvent.press(screen.getByText(`Heart ${first.item_name}`));

  it('stays in edit mode while a favorite is left', async () => {
    await openFavorites([first, second]);
    await longPressFavorite();
    await fireEvent.press(removeFavoriteButtons()[0]);

    expect(removeFavoriteButtons()).toHaveLength(1);
    expect(done()).toBeTruthy();
  });

  it('ends edit mode after the last favorite, so one added later does not start in it', async () => {
    await openFavorites([first]);
    await longPressFavorite();
    await fireEvent.press(removeFavoriteButtons()[0]);

    expect(screen.getByText('No favorites yet')).toBeTruthy();
    expect(done()).toBeNull();

    await heartElsewhere();
    expect(tile()).toBeTruthy();
    expect(removeFavoriteButtons()).toHaveLength(0);
    expect(done()).toBeNull();
  });

  it('ends edit mode when the last favorite is removed on another screen', async () => {
    await openFavorites([first]);
    await longPressFavorite();
    await heartElsewhere();

    expect(done()).toBeNull();
    await heartElsewhere();
    expect(removeFavoriteButtons()).toHaveLength(0);
  });
});

describe('ProfileSavedSection delete list', () => {
  const askToDelete = () => fireEvent.press(screen.getByRole('button', { name: 'Delete list' }));

  it('keeps the list when the dialog is cancelled', async () => {
    await openList();
    await askToDelete();
    expect(screen.getByText('Are you sure you want to delete "Summer"?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('2 items')).toBeTruthy();
    expect((await saved()).lists).toHaveLength(2);
  });

  it('deletes that list only and returns to the overview', async () => {
    await openList();
    await askToDelete();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    });
    expect(screen.queryByText('Summer')).toBeNull();
    expect(screen.getByText('Winter')).toBeTruthy();
    expect((await saved()).lists.map((l: { id: string }) => l.id)).toEqual(['b']);
  });
});

describe('ProfileSavedSection Android Back', () => {
  it('returns to the lists overview from an open list, once', async () => {
    await openList();
    expect(await pressBack()).toBe(true);
    expect(screen.getByText('Create New List')).toBeTruthy();
    expect(screen.queryByText('2 items')).toBeNull();
    // On the overview, Back is left to navigation.
    expect(await pressBack()).toBe(false);
  });

  it('ends edit mode when Back closes the list', async () => {
    await openList();
    await enterEditMode();
    await pressBack();
    await fireEvent.press(screen.getByText('Summer'));
    expect(removeButtons()).toHaveLength(0);
  });

  it('stops listening after the header arrow closes the list', async () => {
    await openList();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to lists' }));
    expect(await pressBack()).toBe(false);
  });

  it('leaves Back alone while another screen has focus', async () => {
    await openList();
    mockFocused = false;
    await screen.rerender(<ProfileSavedSection contentTab="lists" />);
    expect(await pressBack()).toBe(false);
    expect(screen.getByText('2 items')).toBeTruthy();
  });

  it('leaves Back alone while the pager shows another pane', async () => {
    await openList();
    await screen.rerender(<ProfileSavedSection contentTab="lists" paneVisible={false} />);
    expect(await pressBack()).toBe(false);
    expect(screen.getByText('2 items')).toBeTruthy();
  });
});

describe('ProfileSavedSection price drops', () => {
  const unchanged = { ...makeProduct(1), saved_price: '$1' };
  const cheaper = { ...makeProduct(2), saved_price: '$9' };

  const names = () =>
    screen.getAllByRole('button', { name: /Item \d/ }).map((n) => n.props.accessibilityLabel.match(/Item \d/)[0]);

  it.each(['favorites', 'lists'] as const)('shows the cheaper item first in %s', async (tab) => {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        subscribedStores: [],
        favorites: [unchanged, cheaper],
        lists: [{ id: 'a', name: 'Summer', products: [unchanged, cheaper], createdAt }],
        favoritesNewestFirst: true,
      })
    );
    await render(<ProfileSavedSection contentTab={tab} />, { wrapper: Providers });
    await act(async () => {});
    if (tab === 'lists') await fireEvent.press(screen.getByText('Summer'));
    expect(names()).toEqual(['Item 2', 'Item 1']);
  });
});
