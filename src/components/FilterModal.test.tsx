import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FilterModal from './FilterModal';
import { Providers } from '../testUtils';

jest.mock('../hooks/useProducts', () => ({
  useProducts: () => ({ getAllStores: () => ['Nike', 'Zara', 'Gap'] }),
}));

const KEY = '@mall_e_user_data';

const renderModal = async (selected: string[], onChange = jest.fn()) => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ subscribedStores: ['Nike', 'Zara', 'Gap'], favorites: [], lists: [], favoritesNewestFirst: true })
  );
  await render(
    <FilterModal visible onClose={jest.fn()} selectedStores={selected} onStoresChange={onChange} showSubscribedOnly />,
    { wrapper: Providers }
  );
  await act(async () => {});
  return onChange;
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('FilterModal reset', () => {
  it('has one reset action and no Show All or Clear Filters', async () => {
    await renderModal(['Nike']);
    expect(screen.getByText('Reset')).toBeTruthy();
    expect(screen.queryByText('Show All')).toBeNull();
    expect(screen.queryByText('Clear Filters')).toBeNull();
  });

  it('reset clears the selection so the feed shows every followed store', async () => {
    const onChange = await renderModal(['Nike']);
    await fireEvent.press(screen.getByText('Reset'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('reset is disabled when no filter is applied', async () => {
    const onChange = await renderModal([]);
    await fireEvent.press(screen.getByText('Reset'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows how many stores match', async () => {
    await renderModal(['Nike', 'Zara']);
    expect(screen.getByText('2 of 3 stores selected')).toBeTruthy();
  });

  it('counts every store when nothing is selected', async () => {
    await renderModal([]);
    expect(screen.getByText('3 of 3 stores selected')).toBeTruthy();
  });
});
