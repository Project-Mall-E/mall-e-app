// src/types/index.ts
import type { SizePreferences } from '../utils/sizeProfile';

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

export interface PublicList extends List {
  user_id: string;
  profile?: Profile;
}

export interface UserData {
  subscribedStores: string[];
  favorites: Product[];
  lists: List[];
  /** When true, `favorites` is stored/displayed with most recently favorited first. */
  favoritesNewestFirst?: boolean;
}

export interface Profile {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  /** Public Storage URL when set (see `avatars` bucket, path `{user_id}/...`). */
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
  /** Null until the user finishes onboarding. */
  onboarded_at: string | null;
  /** Gender facet value (`mens`, `womens`). Null means show everything. */
  gender_preference: string | null;
  /** `womens`, `mens`, `girls`, `boys`, `toddler`, `baby`. Empty or null means no choice. */
  shopping_for: string[] | null;
  size_preferences: SizePreferences | null;
  category_preferences: string[] | null;
  price_min: number | null;
  price_max: number | null;
}

export type RootStackParamList = {
  MainTabs: { screen?: keyof BottomTabParamList; params?: BottomTabParamList['Search'] } | undefined;
  ProductDetail: { product: Product };
  UserProfile: { userId: string };
  ListDetail: { list: PublicList };
  Settings: undefined;
  Stores: undefined;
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
