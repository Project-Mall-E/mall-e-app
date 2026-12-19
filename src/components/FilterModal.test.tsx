import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import FilterModal from './FilterModal';
import { Providers } from '../testUtils';

const BOTTOM_INSET = 34;

describe('FilterModal', () => {
  it('lifts the Apply button above the bottom system inset', async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 400, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom: BOTTOM_INSET },
        }}
      >
        <FilterModal visible onClose={() => {}} selectedStores={[]} onStoresChange={() => {}} />
      </SafeAreaProvider>,
      { wrapper: Providers }
    );
    let node = screen.getByText(/^Apply/).parent;
    while (node && StyleSheet.flatten(node.props.style)?.marginBottom === undefined) {
      node = node.parent;
    }
    expect(StyleSheet.flatten(node?.props.style).marginBottom).toBe(16 + BOTTOM_INSET);
  });
});
