// src/types/index.ts
import type { SizePreferences } from '../utils/sizeProfile';
import type { TableRow } from './db';

export interface Product {
  store: string;
  item_name: string;
  item_image_link: string;
  item_image_links?: string[];
  item_link: string;
  price: string;
  tags: string[];
  /** Optional: from Supabase `item_descriptions` */
  item_descriptions?: string[];
  /** Optional: list price before a markdown, as text, e.g. "$80" */
  original_price?: string;
  on_sale?: boolean;
  color_name?: string;
  /** Optional: products that are colour variants of one style share this */
  style_group_id?: string;
  /** Set in a feed when the product has no information to match the profile with. */
  match_level?: number;
  /** Price text from when the item was saved to the account. Only set on favorites and list items. */
  saved_price?: string;
  /** Set on a saved product that the catalog no longer has. */
  unavailable?: boolean;
}

export interface List {
  id: string;
  name: string;
  description?: string;
  products: Product[];
  createdAt: string;
  user_id?: string;
  is_public?: boolean;
}

export interface UserData {
  subscribedStores: string[];
  favorites: Product[];
  lists: List[];
  /** When true, `favorites` is stored/displayed with most recently favorited first. */
  favoritesNewestFirst?: boolean;
}

/**
 * A row of `profiles`.
 * - `avatar_url`: public Storage URL when set (see `avatars` bucket, path `{user_id}/...`).
 * - `onboarded_at`: null until the user finishes onboarding.
 * - `gender_preference`: gender facet value (`mens`, `womens`). Null means show everything.
 * - `shopping_for`: `womens`, `mens`, `girls`, `boys`, `toddler`, `baby`. Empty or null means no choice.
 */
export type Profile = Omit<TableRow<'profiles'>, 'size_preferences'> & {
  /** JSON in the database, read with `readSizePreferences`. */
  size_preferences: SizePreferences | null;
};

export type RootStackParamList = {
  MainTabs: { screen?: keyof BottomTabParamList; params?: BottomTabParamList['Search'] } | undefined;
  ProductDetail: { product: Product };
  Settings: undefined;
  Stores: undefined;
  /** Sign in or sign up from the signed-out app. */
  Account: { start?: keyof AuthStackParamList } | undefined;
};

export type AuthStackParamList = {
  SignIn: undefined;
  SignUp: undefined;
};

export type BottomTabParamList = {
  Home: undefined;
  Explore: { refresh?: number } | undefined;
  /** `tag`: a product tag to search for, cleared once Search has applied it. */
  Search: { tag?: string } | undefined;
  Profile: undefined;
};
/** One size of a product, as `products.sizes` stores it. */
export interface ProductSize {
  /** The store's own words. */
  label: string;
  /** Null when the label is not known. */
  system: string | null;
  value: string | null;
  /** Null when the store does not say. */
  in_stock: boolean | null;
}

/** A size that the user saved in the shopping profile. */
export interface SavedSize {
  system: string;
  value: string;
}
