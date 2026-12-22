import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import HomeScreen from "./HomeScreen";
import { Providers } from "../testUtils";
import { lightColors } from "../context/ThemeContext";
import { supabase } from "../lib/supabase";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let mockProfile: object | null = null;
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, profile: mockProfile, refreshProfile: jest.fn() }),
}));

const rpc = supabase.rpc as jest.Mock;

const row = (n: number, store = "AmericanEagle") => ({
  id: n,
  rank: 0,
  store,
  item_name: `Item ${n}`,
  item_image_link: `https://img/${n}.jpg`,
  item_image_links: [`https://img/${n}.jpg`],
  item_link: `https://shop/${n}`,
  price_text: `$${n}`,
  price: n,
  original_price: n,
  on_sale: false,
  color_name: null,
  style_group_id: `s${n}`,
  tags: [],
});

type Mode = { products?: unknown[]; error?: boolean };
let mode: Mode = {};

beforeEach(async () => {
  mockNavigate.mockReset();
  rpc.mockReset();
  mockProfile = null;
  mode = { products: [row(1), row(2)] };
  await AsyncStorage.clear();
  rpc.mockImplementation((name: string) => {
    if (name === "search_catalog_facets") return Promise.resolve({ data: [], error: null });
    if (mode.error) return Promise.resolve({ data: null, error: new Error("boom") });
    return Promise.resolve({ data: mode.products ?? [], error: null });
  });
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const productCalls = () => rpc.mock.calls.filter(c => c[0] === "search_catalog");
const lastArgs = () => productCalls()[productCalls().length - 1][1];

const mensProfile = { gender_preference: "mens", category_preferences: [], price_min: null, price_max: null, onboarded_at: "x" };

describe("HomeScreen header", () => {
  it('shows the Mall-E logo in place of the text "Home"', async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    expect(screen.getAllByLabelText("Mall-E").length).toBeGreaterThan(0);
    expect(screen.getByText("BETA")).toBeTruthy();
    expect(screen.queryByText("Home")).toBeNull();
    expect(screen.getByPlaceholderText("Search your stores")).toBeTruthy();
  });

  it("paints the status bar strip the header color and leaves the feed as it was", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    const header = StyleSheet.flatten(screen.getByTestId("home-sticky-header").props.style);
    expect(screen.getByTestId("home-safe-area")).toHaveStyle({ backgroundColor: header.backgroundColor });
    expect(screen.getByTestId("home-content")).toHaveStyle({ backgroundColor: lightColors.surface });
    expect(header.backgroundColor).toBe(lightColors.background);
  });

  it("keeps the header outside the list and keeps search working", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    expect(screen.getByTestId("home-sticky-header")).toBeTruthy();
    expect(screen.getByTestId("home-header-mark")).toBeTruthy();
    await fireEvent.scroll(await screen.findByText("Item 1"), { nativeEvent: { contentOffset: { y: 200 } } });
    await fireEvent.changeText(screen.getByPlaceholderText("Search your stores"), "shoes");
    expect(screen.getByPlaceholderText("Search your stores").props.value).toBe("shoes");
    await fireEvent.press(screen.getAllByLabelText("Clear search")[0]);
    expect(screen.getByPlaceholderText("Search your stores").props.value).toBe("");
  });
});

describe("HomeScreen profile defaults", () => {
  it("loads products with the gender and the followed stores from the profile", async () => {
    mockProfile = { ...mensProfile, price_max: 80 };
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("Item 1")).toBeTruthy();
    expect(lastArgs()).toEqual(
      expect.objectContaining({ q: "", gender: "mens", stores: ["AmericanEagle"], price_max: 80 })
    );
    expect(screen.getByLabelText("Men's, tap to remove")).toBeTruthy();
    expect(screen.getByLabelText("American Eagle, tap to remove")).toBeTruthy();
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
  });

  it("shows no gender chip and sends no gender for a user without one", async () => {
    mockProfile = { ...mensProfile, gender_preference: null };
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(lastArgs().gender).toBeNull();
    expect(screen.queryByLabelText(/Men's|Women's/)).toBeNull();
  });

  it("removing a chip searches again, offers a reset, and the reset restores the defaults", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Men's, tap to remove"));
    await waitFor(() => expect(lastArgs().gender).toBeNull());
    expect(screen.queryByLabelText("Men's, tap to remove")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Reset to my profile"));
    await waitFor(() => expect(lastArgs().gender).toBe("mens"));
    expect(screen.getByLabelText("Men's, tap to remove")).toBeTruthy();
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
  });

  it("shows each active filter as one chip while the filter panel is open", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(screen.getAllByLabelText("Men's, tap to remove")).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText("Filters"));
    expect(screen.getByTestId("search-filter-bar")).toBeTruthy();
    expect(screen.getAllByLabelText("Men's, tap to remove")).toHaveLength(1);
    expect(screen.getAllByLabelText("American Eagle, tap to remove")).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText("Men's, tap to remove"));
    expect(screen.queryByLabelText("Men's, tap to remove")).toBeNull();
    expect(screen.getByTestId("search-filter-bar")).toBeTruthy();
  });

  it("does not write a changed filter to the profile", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Men's, tap to remove"));
    await waitFor(() => expect(lastArgs().gender).toBeNull());
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("opens the filter panel from the Filters button", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Filters"));
    expect(screen.getByTestId("home-filter-panel")).toBeTruthy();
    expect(screen.getByLabelText("Gender filter")).toBeTruthy();
  });
});

describe("HomeScreen empty and error states", () => {
  it("names the active filters and clears them", async () => {
    mockProfile = mensProfile;
    mode = { products: [] };
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("No products match Men's, American Eagle")).toBeTruthy();
    mode = { products: [row(7)] };
    await fireEvent.press(screen.getByText("Clear filters"));
    expect(await screen.findByText("Item 7")).toBeTruthy();
    expect(lastArgs().gender).toBeNull();
    expect(lastArgs().stores).toBeNull();
  });

  it("shows an error with Retry, and Retry loads again", async () => {
    mockProfile = mensProfile;
    mode = { error: true };
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("Could not load your Home")).toBeTruthy();
    mode = { products: [row(3)] };
    await fireEvent.press(screen.getByText("Retry"));
    expect(await screen.findByText("Item 3")).toBeTruthy();
  });

  it("sends Discover stores to the Stores screen and makes no product request", async () => {
    await AsyncStorage.setItem(
      "@mall_e_user_data",
      JSON.stringify({ subscribedStores: [], favorites: [], lists: [], favoritesNewestFirst: true })
    );
    await render(<HomeScreen />, { wrapper: Providers });
    await fireEvent.press(await screen.findByText("Discover stores"));
    expect(mockNavigate).toHaveBeenCalledWith("Stores");
    expect(productCalls()).toHaveLength(0);
  });
});
