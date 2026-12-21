import React from 'react';
import { TextInput } from 'react-native';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CreateListModal from './CreateListModal';
import { Providers } from '../testUtils';

const KEY = '@mall_e_user_data';
const DUPLICATE = 'You already have a list with this name.';

const onClose = jest.fn();
const onCreate = jest.fn();

const renderModal = async () => {
  const lists = [{ id: '1', name: 'Summer', products: [], createdAt: '2026-01-01T00:00:00.000Z' }];
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ subscribedStores: [], favorites: [], lists, favoritesNewestFirst: true })
  );
  await render(<CreateListModal visible onClose={onClose} onCreate={onCreate} />, {
    wrapper: Providers,
  });
  await act(async () => {});
};

const type = (value: string) => fireEvent.changeText(screen.getByPlaceholderText('List name'), value);
const createButton = () => screen.getByRole('button', { name: 'Create' });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('CreateListModal', () => {
  it.each(['', '   '])('disables Create for the empty name %j', async value => {
    await renderModal();
    await type(value);

    expect(createButton()).toBeDisabled();
    await fireEvent.press(createButton());
    await fireEvent(screen.getByPlaceholderText('List name'), 'submitEditing');
    expect(onCreate).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText(DUPLICATE)).toBeNull();
  });

  it.each(['Summer', '  sUMMER '])('rejects the taken name %j and says why', async value => {
    await renderModal();
    await type(value);

    expect(screen.getByText(DUPLICATE)).toBeTruthy();
    expect(createButton()).toBeDisabled();
    await fireEvent(screen.getByPlaceholderText('List name'), 'submitEditing');
    expect(onCreate).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('creates a new name, trimmed', async () => {
    await renderModal();
    await type(' Winter ');

    expect(screen.queryByText(DUPLICATE)).toBeNull();
    expect(createButton()).toBeEnabled();
    await fireEvent.press(createButton());
    expect(onCreate).toHaveBeenCalledWith('Winter');
    expect(onClose).toHaveBeenCalled();
  });

  it('focuses the name field once the modal is shown', async () => {
    const focus = jest.fn();
    const spy = jest.spyOn(TextInput.prototype as any, 'focus').mockImplementation(focus);
    await renderModal();
    const [modal] = screen.container.queryAll(node => node.type === 'Modal');
    await fireEvent(modal, 'show');

    await waitFor(() => expect(focus).toHaveBeenCalled());
    spy.mockRestore();
  });
});
