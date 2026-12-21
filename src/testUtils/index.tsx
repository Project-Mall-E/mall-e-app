import React, { ReactNode } from 'react';
import { ThemeProvider } from '../context/ThemeContext';
import { UserProvider } from '../context/UserContext';
import { Product } from '../types';

export const TEST_USER_ID = 'test-user';

export const Providers = ({ children }: { children: ReactNode }) => (
  <ThemeProvider>
    <UserProvider userId={TEST_USER_ID}>{children}</UserProvider>
  </ThemeProvider>
);

export const makeProduct = (n: number): Product => ({
  store: `Store${n}`,
  item_name: `Item ${n}`,
  item_image_link: `https://example.test/${n}.png`,
  item_link: `https://example.test/item/${n}`,
  price: `$${n}.00`,
  tags: [],
});
