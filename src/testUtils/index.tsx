import React, { ReactNode } from 'react';
import { act } from '@testing-library/react-native';
import { ThemeProvider } from '../context/ThemeContext';
import { AccountRequestProvider } from '../context/AccountRequestContext';
import { SAVE_DELAY_MS, UserProvider } from '../context/UserContext';
import { Product } from '../types';

export const TEST_USER_ID = 'test-user';

export const Providers = ({ children }: { children: ReactNode }) => (
  <ThemeProvider>
    <AccountRequestProvider>
      <UserProvider userId={TEST_USER_ID}>{children}</UserProvider>
    </AccountRequestProvider>
  </ThemeProvider>
);

export const makeProduct = (n: number): Product => ({
  store: `Store${n}`,
  item_name: `Item ${n}`,
  item_image_link: `https://example.test/${n}.png`,
  item_link: `https://example.test/item/${n}`,
  price: `$${n}`,
  tags: [],
});

/** Lets the delayed write of the saved items happen. */
export const waitForSave = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, SAVE_DELAY_MS + 50)));

type TreeNode = { type: unknown; props: Record<string, unknown>; parent: TreeNode | null };

/** The scroll views that an element is rendered inside, a dialog's own and those outside it. */
export function scrollViewsAbove(element: unknown) {
  const found: TreeNode[] = [];
  for (let node = (element as TreeNode).parent; node; node = node.parent) {
    if (node.type === 'RCTScrollView') found.push(node);
  }
  return found;
}
