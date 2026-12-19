import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import SearchBar from './SearchBar';
import { Providers } from '../testUtils';

const renderBar = async (value: string, onChangeText = jest.fn()) => {
  await render(<SearchBar value={value} onChangeText={onChangeText} placeholder="Search your stores" />, {
    wrapper: Providers,
  });
  return onChangeText;
};

describe('SearchBar', () => {
  it('shows the placeholder and reports typing', async () => {
    const onChangeText = await renderBar('');
    await fireEvent.changeText(screen.getByPlaceholderText('Search your stores'), 'shoes');
    expect(onChangeText).toHaveBeenCalledWith('shoes');
  });

  it('hides the clear button when the box is empty or blank', async () => {
    await renderBar('   ');
    expect(screen.queryByLabelText('Clear search')).toBeNull();
  });

  it('clears the text when the clear button is pressed', async () => {
    const onChangeText = await renderBar('shoes');
    await fireEvent.press(screen.getByLabelText('Clear search'));
    expect(onChangeText).toHaveBeenCalledWith('');
  });
});
