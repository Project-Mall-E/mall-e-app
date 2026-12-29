import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import { Animated, BackHandler, StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import HomeScreen from "./HomeScreen";
import { headerHeights } from "./homeHeaderMotion";
import { Providers, TEST_USER_ID } from "../testUtils";
import { lightColors } from "../context/ThemeContext";
import { supabase } from "../lib/supabase";
import type { FeedRow } from "../utils/feedRows";

const mockNavigate = jest.fn();
let mockFocused = true;
jest.mock("@react-navigation/native", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect: () => void | (() => void)) => {
      const focused = mockFocused;
      useEffect(() => (focused ? effect() : undefined), [effect, focused]);
    },
  };
});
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

const follow = (subscribedStores: string[]) =>
  AsyncStorage.setItem(
    "@mall_e_user_data",
    JSON.stringify({ subscribedStores, favorites: [], lists: [], favoritesNewestFirst: true })
  );

type Mode = { products?: unknown[]; error?: boolean };
let mode: Mode = {};

beforeEach(async () => {
  mockNavigate.mockReset();
  rpc.mockReset();
  mockProfile = null;
  mode = { products: [row(1), row(2)] };
  await AsyncStorage.clear();
  // No followed stores unless a test follows some, so "New in" has no store filter.
  await follow([]);
  rpc.mockImplementation((name: string) => {
    if (name === "search_catalog_facets") return Promise.resolve({ data: [], error: null });
    if (mode.error) return Promise.resolve({ data: null, error: new Error("boom") });
    return Promise.resolve({ data: mode.products ?? [], error: null });
  });
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

// A search with text asks `search_catalog`; a browse feed asks `shuffled_products_by_store`, with no text.
const productCalls = () => rpc.mock.calls.filter(c => c[0] !== "search_catalog_facets");
const lastArgs = () => productCalls()[productCalls().length - 1][1];

function mensProfileValues() {
  return { gender_preference: "mens", category_preferences: [] as string[], price_min: null, price_max: null as number | null, onboarded_at: "x" };
}
const mensProfile = mensProfileValues();

const tab = (name: string) => screen.getByRole("tab", { name });
const openShops = async () => {
  await fireEvent.press(tab("Your shops"));
};

describe("HomeScreen header", () => {
  it("shows the logo, the icons and three tabs, with New in selected", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    expect(screen.getAllByLabelText("Mall-E").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Search")).toBeTruthy();
    expect(screen.getByLabelText("Filters")).toBeTruthy();
    expect(tab("New in").props.accessibilityState).toEqual({ selected: true });
    expect(tab("Your shops").props.accessibilityState).toEqual({ selected: false });
    expect(tab("On sale").props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByTestId("home-tab-underline-new")).toBeTruthy();
    expect(screen.queryByPlaceholderText(/Search/)).toBeNull();
    expect(screen.queryByTestId("home-filter-dot")).toBeNull();
    expect(screen.queryByTestId("home-filter-chips")).toBeNull();
  });

  it("paints the status bar strip the header color and leaves the feed as it was", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    const header = StyleSheet.flatten(screen.getByTestId("home-sticky-header").props.style);
    expect(screen.getByTestId("home-safe-area")).toHaveStyle({ backgroundColor: header.backgroundColor });
    expect(screen.getByTestId("home-content")).toHaveStyle({ backgroundColor: lightColors.surface });
    expect(header.backgroundColor).toBe(lightColors.background);
  });

  it("opens a search field from the icon, and the close button clears it and brings back the logo", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Search"));
    const field = screen.getByPlaceholderText("Search all stores");
    expect(field.props.autoFocus).toBe(true);
    expect(screen.queryByLabelText("Mall-E")).toBeNull();
    await fireEvent.changeText(field, "shoes");
    await waitFor(() => expect(lastArgs().q).toBe("shoes"));
    await fireEvent.press(screen.getByLabelText("Close search"));
    expect(screen.queryByPlaceholderText(/Search/)).toBeNull();
    expect(screen.getByLabelText("Mall-E")).toBeTruthy();
    await waitFor(() => expect(lastArgs().q).toBeUndefined());
  });

  it("hides the logo row when scrolled down, and shows it again on the follow message", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    const hidden = () =>
      screen.getByTestId("home-logo-row", { includeHiddenElements: true }).props.accessibilityElementsHidden;
    await fireEvent.scroll(await screen.findByText("Item 1"), { nativeEvent: { contentOffset: { y: 200 } } });
    expect(hidden()).toBe(true);
    expect(tab("Your shops")).toBeTruthy();
    await openShops();
    expect(await screen.findByText("Discover stores")).toBeTruthy();
    expect(hidden()).toBe(false);
  });

  it("drops the logo row from screen readers at the limit, and gives it back above it", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    const hidden = () =>
      screen.getByTestId("home-logo-row", { includeHiddenElements: true }).props.accessibilityElementsHidden;
    const item = await screen.findByText("Item 1");
    const scrollTo = (y: number) => fireEvent.scroll(item, { nativeEvent: { contentOffset: { y } } });
    await scrollTo(51);
    expect(hidden()).toBe(false);
    await scrollTo(52);
    expect(hidden()).toBe(true);
    await scrollTo(300);
    expect(hidden()).toBe(true);
    await scrollTo(20);
    expect(hidden()).toBe(false);
  });

  it("slides the header and the panel up with the native driver and never resizes them", async () => {
    const event = jest.spyOn(Animated, "event");
    const interpolate = jest.spyOn(Animated.Value.prototype, "interpolate");
    mockProfile = mensProfileValues();
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(event.mock.calls[0][1]).toEqual(expect.objectContaining({ useNativeDriver: true }));
    expect(interpolate).toHaveBeenCalledWith(expect.objectContaining({ inputRange: [0, 52], outputRange: [0, -52] }));
    await fireEvent.press(screen.getByLabelText("Filters"));
    const header = StyleSheet.flatten(screen.getByTestId("home-sticky-header").props.style);
    const panel = StyleSheet.flatten(screen.getByTestId("home-filter-panel").props.style);
    expect(header.height).toBe(headerHeights(false).full);
    expect(panel.top).toBe(headerHeights(false).full);
    expect(panel.transform).toEqual(header.transform);
    expect(screen.getByTestId("home-content")).toHaveStyle({ overflow: "hidden" });
  });

  it("names the scope of the tab in the search field", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await fireEvent.press(screen.getByLabelText("Search"));
    await openShops();
    expect(screen.getByPlaceholderText("Search your shops")).toBeTruthy();
    await fireEvent.press(tab("On sale"));
    expect(screen.getByPlaceholderText("Search all stores")).toBeTruthy();
  });
});

describe("HomeScreen tabs", () => {
  const profile = { ...mensProfileValues(), price_max: 80, category_preferences: ["jeans"] };

  it("sends the filters of each tab", async () => {
    await follow(["AmericanEagle"]);
    mockProfile = profile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    const shared = { gender: "mens", category: "jeans", price_max: 80 };
    await waitFor(() => expect(lastArgs().stores).toEqual(["AmericanEagle"]));
    expect(lastArgs()).toEqual(expect.objectContaining({ ...shared, only_on_sale: null }));
    await openShops();
    await waitFor(() => expect(lastArgs().stores).toEqual(["AmericanEagle"]));
    expect(lastArgs()).toEqual(expect.objectContaining({ ...shared, only_on_sale: null }));
    await fireEvent.press(tab("On sale"));
    await waitFor(() => expect(lastArgs().only_on_sale).toBe(true));
    expect(lastArgs()).toEqual(expect.objectContaining({ ...shared, stores: null }));
  });

  it("starts a new tab with its own filters", async () => {
    await follow(["AmericanEagle"]);
    mockProfile = profile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Filters"));
    await fireEvent.press(screen.getByLabelText("Gender filter"));
    await fireEvent.press(tab("On sale"));
    await waitFor(() => expect(lastArgs().only_on_sale).toBe(true));
    await fireEvent.press(screen.getByLabelText("Clear all filters"));
    expect(screen.getByTestId("home-filter-dot")).toBeTruthy();
    await openShops();
    expect(screen.queryByTestId("home-filter-dot")).toBeNull();
    await waitFor(() => expect(lastArgs().gender).toBe("mens"));
  });

  it("asks to follow a store on Your shops only", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("Item 1")).toBeTruthy();
    expect(screen.queryByText("Discover stores")).toBeNull();
    await openShops();
    expect(await screen.findByText("Discover stores")).toBeTruthy();
    const before = productCalls().length;
    await fireEvent.press(screen.getByText("Discover stores"));
    expect(mockNavigate).toHaveBeenCalledWith("Stores");
    expect(productCalls()).toHaveLength(before);
    await fireEvent.press(tab("On sale"));
    expect(await screen.findByText("Item 1")).toBeTruthy();
    expect(screen.queryByText("Discover stores")).toBeNull();
  });
});

describe("HomeScreen filters", () => {
  const changePrice = async () => {
    await fireEvent.press(screen.getByLabelText("Filters"));
    await fireEvent.press(screen.getByLabelText("Price filter"));
    await fireEvent.press(screen.getByLabelText("Under $25"));
  };

  it("loads products with the gender from the profile and shows no filter row", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(lastArgs().gender).toBe("mens");
    expect(screen.queryByTestId("home-filter-chips")).toBeNull();
  });

  it("sends no gender for a user without one", async () => {
    mockProfile = { ...mensProfile, gender_preference: null };
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(lastArgs().gender).toBeNull();
  });

  it("opens the panel from the filter icon", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Filters"));
    expect(screen.getByTestId("home-filter-panel")).toBeTruthy();
    expect(screen.queryByTestId("home-filter-dot")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Filters"));
    expect(screen.queryByTestId("home-filter-panel")).toBeNull();
  });

  it("starts the list below the filter panel while it is open, at each height of the panel", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    const spacer = () => StyleSheet.flatten(screen.getByTestId("home-list-spacer").props.style).height;
    const layout = (height: number) =>
      fireEvent(screen.getByTestId("home-filter-panel"), "layout", { nativeEvent: { layout: { height } } });
    const closed = headerHeights(false).full;
    expect(spacer()).toBe(closed);
    await fireEvent.press(screen.getByLabelText("Filters"));
    await layout(61);
    expect(spacer()).toBe(closed + 61);
    await fireEvent.press(screen.getByLabelText("Price filter"));
    await layout(105);
    expect(spacer()).toBe(closed + 105);
    await fireEvent.press(screen.getByLabelText("Filters"));
    expect(spacer()).toBe(closed);
  });

  it("shows the dot and the row after a change, and Reset takes both away", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await changePrice();
    await waitFor(() => expect(lastArgs().price_max).toBe(25));
    expect(screen.getByTestId("home-filter-dot")).toBeTruthy();
    expect(screen.getAllByLabelText("Men's, tap to remove")).toHaveLength(1);
    expect(screen.getAllByLabelText("Under $25, tap to remove")).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText("Reset to my profile"));
    await waitFor(() => expect(lastArgs().price_max).toBeNull());
    expect(screen.queryByTestId("home-filter-dot")).toBeNull();
    expect(screen.queryByTestId("home-filter-chips")).toBeNull();
    expect(lastArgs().gender).toBe("mens");
  });

  it("removes a filter from its chip without writing to the profile", async () => {
    mockProfile = mensProfile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await changePrice();
    await fireEvent.press(screen.getByLabelText("Men's, tap to remove"));
    await waitFor(() => expect(lastArgs().gender).toBeNull());
    // Only the store list is read; no table is written.
    expect((supabase.from as jest.Mock).mock.calls.filter(c => c[0] !== "stores")).toEqual([]);
  });
});

describe("HomeScreen empty and error states", () => {
  it("names the active filters and clears them", async () => {
    mockProfile = mensProfile;
    mode = { products: [] };
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("No products match Men's")).toBeTruthy();
    mode = { products: [row(7)] };
    await fireEvent.press(screen.getByText("Clear filters"));
    expect(await screen.findByText("Item 7")).toBeTruthy();
    expect(lastArgs().gender).toBeNull();
  });

  it("keeps the followed stores when it clears filters on Your shops", async () => {
    await follow(["AmericanEagle"]);
    mockProfile = mensProfile;
    mode = { products: [] };
    await render(<HomeScreen />, { wrapper: Providers });
    await openShops();
    expect(await screen.findByText("No products match Men's, American Eagle")).toBeTruthy();
    mode = { products: [row(7)] };
    await fireEvent.press(screen.getByText("Clear filters"));
    expect(await screen.findByText("Item 7")).toBeTruthy();
    expect(lastArgs().gender).toBeNull();
    expect(lastArgs().stores).toEqual(["AmericanEagle"]);
  });

  it("offers no clear button when only the tab's own filter is active", async () => {
    mode = { products: [] };
    await render(<HomeScreen />, { wrapper: Providers });
    await fireEvent.press(tab("On sale"));
    expect(await screen.findByText("No products match On sale")).toBeTruthy();
    expect(screen.queryByText("Clear filters")).toBeNull();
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
});

describe("HomeScreen New in with followed stores", () => {
  const chip = () => screen.getByLabelText("Your shops, tap to show all stores");
  const followed = ["AmericanEagle", "Gap"];
  const open = async () => {
    await follow(followed);
    await render(<HomeScreen />, { wrapper: Providers });
    await waitFor(() => expect(lastArgs().stores).toEqual(followed));
    await screen.findByText("Item 1");
  };
  const search = () => fireEvent.press(screen.getByLabelText("Search"));

  it("starts with the followed stores, one removable chip and nothing marked as changed", async () => {
    await open();
    expect(lastArgs().recent_pool).toBe(200);
    expect(chip()).toBeTruthy();
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
    expect(screen.queryByTestId("home-filter-dot")).toBeNull();
    await search();
    expect(screen.getByPlaceholderText("Search your shops")).toBeTruthy();
  });

  it("shows only the store chip in the default state, even with profile filters", async () => {
    mockProfile = mensProfile;
    await open();
    expect(chip()).toBeTruthy();
    expect(screen.queryByLabelText("Men's, tap to remove")).toBeNull();
  });

  it("starts the list below the filter row", async () => {
    await open();
    const spacer = StyleSheet.flatten(screen.getByTestId("home-list-spacer").props.style).height;
    expect(spacer).toBe(headerHeights(true).full);
  });

  it("shows all stores after one tap on the chip, and Reset brings the followed stores back", async () => {
    await open();
    await fireEvent.press(chip());
    await waitFor(() => expect(lastArgs().stores).toBeNull());
    expect(screen.queryByLabelText("Your shops, tap to show all stores")).toBeNull();
    expect(screen.getByTestId("home-filter-dot")).toBeTruthy();
    await search();
    expect(screen.getByPlaceholderText("Search all stores")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Reset to my profile"));
    await waitFor(() => expect(lastArgs().stores).toEqual(followed));
    expect(chip()).toBeTruthy();
    expect(screen.queryByTestId("home-filter-dot")).toBeNull();
    // The followed stores are unchanged.
    const saved = await AsyncStorage.getItem(`@mall_e_user_data:${TEST_USER_ID}`);
    expect(JSON.parse(saved ?? "{}").subscribedStores).toEqual(followed);
  });

  it("searches the followed stores, then all stores once the filter is removed", async () => {
    await open();
    await search();
    await fireEvent.changeText(screen.getByPlaceholderText("Search your shops"), "shoes");
    await waitFor(() => expect(lastArgs().q).toBe("shoes"));
    expect(lastArgs().stores).toEqual(followed);
    await fireEvent.press(chip());
    await waitFor(() => expect(lastArgs().stores).toBeNull());
    expect(lastArgs().q).toBe("shoes");
  });

  it("has the followed stores again after a tab change", async () => {
    await open();
    await fireEvent.press(chip());
    await waitFor(() => expect(lastArgs().stores).toBeNull());
    await fireEvent.press(tab("On sale"));
    await waitFor(() => expect(lastArgs().only_on_sale).toBe(true));
    expect(lastArgs().stores).toBeNull();
    expect(screen.queryByTestId("home-filter-chips")).toBeNull();
    await fireEvent.press(tab("New in"));
    await waitFor(() => expect(lastArgs().stores).toEqual(followed));
    expect(chip()).toBeTruthy();
  });

  it("offers all stores when the followed stores have nothing, with and without other filters", async () => {
    mode = { products: [] };
    await follow(followed);
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("No products match 2 shops")).toBeTruthy();
    expect(screen.queryByText("Clear filters")).toBeNull();
    mode = { products: [row(7)] };
    await fireEvent.press(screen.getByText("Show all stores"));
    expect(await screen.findByText("Item 7")).toBeTruthy();
    expect(lastArgs().stores).toBeNull();
  });

  it("keeps all stores when it clears the other filters after the stores were removed", async () => {
    mockProfile = mensProfile;
    mode = { products: [] };
    await follow(followed);
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("No products match Men's, 2 shops")).toBeTruthy();
    expect(screen.getByText("Clear filters")).toBeTruthy();
    await fireEvent.press(screen.getByText("Show all stores"));
    expect(await screen.findByText("No products match Men's")).toBeTruthy();
    expect(screen.queryByText("Show all stores")).toBeNull();
    mode = { products: [row(7)] };
    await fireEvent.press(screen.getByText("Clear filters"));
    expect(await screen.findByText("Item 7")).toBeTruthy();
    expect(lastArgs().gender).toBeNull();
    expect(lastArgs().stores).toBeNull();
  });

  it("offers all stores when a search of the followed stores finds nothing", async () => {
    await open();
    mode = { products: [] };
    await search();
    await fireEvent.changeText(screen.getByPlaceholderText("Search your shops"), "zzz");
    expect(await screen.findByText('No products match "zzz"')).toBeTruthy();
    expect(screen.getByText("Clear search")).toBeTruthy();
    await fireEvent.press(screen.getByText("Show all stores"));
    await waitFor(() => expect(lastArgs().stores).toBeNull());
  });

  it("offers no all stores button on Your shops", async () => {
    mode = { products: [] };
    await follow(followed);
    await render(<HomeScreen />, { wrapper: Providers });
    await openShops();
    expect(await screen.findByText("No products match 2 shops")).toBeTruthy();
    expect(screen.queryByText("Show all stores")).toBeNull();
  });

  it("shows no store filter and no follow message with no followed stores", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await waitFor(() => expect(lastArgs().stores).toBeNull());
    await screen.findByText("Item 1");
    expect(screen.queryByTestId("home-filter-chips")).toBeNull();
    expect(screen.queryByText("Discover stores")).toBeNull();
  });
});

describe("HomeScreen Android Back", () => {
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  beforeEach(() => {
    mockFocused = true;
    handlers.length = 0;
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      handlers.push(handler);
      return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
    });
  });

  /** Presses Back and says whether the screen took it. False means Android leaves the app. */
  const back = async () => {
    let taken = false;
    await act(async () => {
      taken = handlers[handlers.length - 1]?.({ type: 'hardwareBackPress', timeStamp: 0 }) === true;
    });
    return taken;
  };
  const open = async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
  };
  const openPriceOptions = async () => {
    await fireEvent.press(screen.getByLabelText("Filters"));
    await fireEvent.press(screen.getByLabelText("Price filter"));
  };

  it("does not take Back when nothing is open", async () => {
    await open();
    expect(await back()).toBe(false);
  });

  it("closes the option row, then the filter row, then leaves Back alone", async () => {
    await open();
    await openPriceOptions();
    expect(await back()).toBe(true);
    expect(screen.queryByLabelText("Under $25")).toBeNull();
    expect(screen.getByTestId("home-filter-panel")).toBeTruthy();
    expect(await back()).toBe(true);
    expect(screen.queryByTestId("home-filter-panel")).toBeNull();
    expect(await back()).toBe(false);
  });

  it("closes search and clears the query", async () => {
    await open();
    await fireEvent.press(screen.getByLabelText("Search"));
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "shoes");
    await waitFor(() => expect(lastArgs().q).toBe("shoes"));
    expect(await back()).toBe(true);
    expect(screen.queryByPlaceholderText(/Search/)).toBeNull();
    await waitFor(() => expect(lastArgs().q).toBeUndefined());
    expect(await back()).toBe(false);
  });

  it("closes the filters before the search when search was opened last", async () => {
    await open();
    await openPriceOptions();
    await fireEvent.press(screen.getByLabelText("Search"));
    await back();
    expect(screen.queryByLabelText("Under $25")).toBeNull();
    await back();
    expect(screen.queryByTestId("home-filter-panel")).toBeNull();
    expect(screen.getByPlaceholderText("Search all stores")).toBeTruthy();
    await back();
    expect(screen.queryByPlaceholderText(/Search/)).toBeNull();
  });

  it("opens the filter row with no options after the icon closed it", async () => {
    await open();
    await openPriceOptions();
    await fireEvent.press(screen.getByLabelText("Filters"));
    await fireEvent.press(screen.getByLabelText("Filters"));
    expect(screen.queryByLabelText("Under $25")).toBeNull();
  });

  it("does not take Back while another screen is in front", async () => {
    mockFocused = false;
    await open();
    await openPriceOptions();
    expect(await back()).toBe(false);
  });
});

describe("HomeScreen start-up requests", () => {
  it("picks from the recent pool on New in only", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    await waitFor(() => expect(productCalls().length).toBeGreaterThan(0));
    expect(lastArgs().recent_pool).toBe(200);
    await fireEvent.press(tab("On sale"));
    await waitFor(() => expect(lastArgs().only_on_sale).toBe(true));
    expect(lastArgs().recent_pool).toBeNull();
  });

  it("sends one product request, no store list and no filter counts until the panel opens", async () => {
    // The default before the saved stores load, as the app shows this screen only after the load.
    await follow(["AmericanEagle"]);
    (supabase.from as jest.Mock).mockClear();
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    const countCalls = () => rpc.mock.calls.filter(c => c[0] === "search_catalog_facets");
    expect(supabase.from).not.toHaveBeenCalled();
    expect(productCalls().map(c => c[0])).toEqual(["shuffled_products_by_store"]);
    expect(countCalls()).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText("Filters"));
    await waitFor(() => expect(countCalls()).toHaveLength(1));
  });
});

describe("HomeScreen size filter", () => {
  it("chooses a size, says what is hidden, and clears it from the empty state", async () => {
    rpc.mockImplementation((name: string) =>
      Promise.resolve({
        data: name === "search_catalog_facets" ? [{ facet: "size", value: "letter:m", n: 2 }] : [],
        error: null,
      }),
    );
    await render(<HomeScreen />, { wrapper: Providers });
    await fireEvent.press(screen.getByLabelText("Filters"));
    await fireEvent.press(screen.getByLabelText("Size filter"));
    await fireEvent.press(await screen.findByText("M (2)"));
    expect(await screen.findByText("No products match size M")).toBeTruthy();
    expect(screen.getByText("Products with no size information are hidden.")).toBeTruthy();
    expect(lastArgs()).toMatchObject({ sizes: [{ sizes: ["letter:m"] }] });
    await fireEvent.press(screen.getByText("Remove size filter"));
    await waitFor(() => expect(lastArgs()).not.toHaveProperty("sizes"));
  });
});

describe("HomeScreen with saved sizes", () => {
  const profile = {
    ...mensProfileValues(),
    gender_preference: null,
    shopping_for: ["womens", "girls"],
    size_preferences: { womens: { ranges: ["plus"], tops: ["letter:1x"] }, girls: { tops: ["kids:8"] } },
  };
  const saved = {
    gender: null,
    genders: ["womens"],
    kids_sections: ["girls"],
    sizes: [
      { section: "womens", sizes: ["letter:1x"] },
      { section: "girls", sizes: ["kids:8"] },
    ],
    match_mode: "prefer",
  };

  it("starts every tab with the sections and sizes, and shows the chip", async () => {
    await follow(["AmericanEagle"]);
    mockProfile = profile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(screen.getByLabelText("Your sizes, tap to show all sizes")).toBeTruthy();
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
    await waitFor(() => expect(lastArgs()).toEqual(expect.objectContaining(saved)));
    // Girls have no saved range, so the one range list would hide their products.
    expect(lastArgs().size_ranges).toBeUndefined();
    await openShops();
    await waitFor(() => expect(lastArgs()).toEqual(expect.objectContaining(saved)));
    await fireEvent.press(tab("On sale"));
    await waitFor(() => expect(lastArgs()).toEqual(expect.objectContaining({ ...saved, only_on_sale: true })));
  });

  it("shows all sizes on a tap and brings them back with Reset", async () => {
    mockProfile = profile;
    await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Your sizes, tap to show all sizes"));
    await waitFor(() => expect(lastArgs().sizes).toBeUndefined());
    expect(lastArgs()).toEqual(expect.objectContaining({ genders: ["womens"], kids_sections: ["girls"] }));
    expect(screen.getByLabelText("All sizes shown, tap to show your sizes")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Reset to my profile"));
    await waitFor(() => expect(lastArgs()).toEqual(expect.objectContaining(saved)));
  });

  it("loads again when the sizes change in the profile", async () => {
    mockProfile = profile;
    const view = await render(<HomeScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    mockProfile = { ...profile, size_preferences: { womens: { tops: ["letter:s"] } } };
    await view.rerender(<HomeScreen />);
    await waitFor(() => expect(lastArgs().sizes).toEqual([{ section: "womens", sizes: ["letter:s"] }]));
  });

  it("says when few products are known to match", async () => {
    mockProfile = profile;
    mode = { products: [row(1), { ...row(2), match_level: 1 }] };
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("Only 1 product is known to come in your sizes.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show all sizes" }));
    await waitFor(() => expect(screen.queryByTestId("few-matches-notice")).toBeNull());
  });

  it("gives a reason on an empty feed", async () => {
    mockProfile = profile;
    mode = { products: [] };
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("No products match your sizes")).toBeTruthy();
  });
});

describe("HomeScreen when the next page fails", () => {
  it("shows every loaded product and a message, and clears it when Retry works", async () => {
    // A full page of one store, so that there is a next one. 22 products end two into a group.
    const rows = Array.from({ length: 22 }, (_, i) => row(i + 1));
    let offline = false;
    rpc.mockImplementation((name: string, args: { cursors?: object | null }) => {
      if (name === "search_catalog_facets") return Promise.resolve({ data: [], error: null });
      if (offline) return Promise.resolve({ data: null, error: new Error("offline") });
      return Promise.resolve({ data: args.cursors ? [row(999)] : rows, error: null });
    });
    await render(<HomeScreen />, { wrapper: Providers });
    const [list] = await screen.findAllByLabelText(/Item \d+, Price/);
    /** The products in the rows of the feed, drawn or not. */
    const inFeed = () => {
      const [feed] = screen.container.queryAll(node => Array.isArray(node.props.data));
      return (feed.props.data as FeedRow[]).flatMap(r =>
        r.type === "full" ? [r.product] : r.type === "pair" ? r.products : [r.large, ...r.small]
      );
    };
    expect(inFeed()).toHaveLength(20);
    offline = true;
    await fireEvent(list, "endReached");
    expect(await screen.findByText(/Could not load more products/)).toBeTruthy();
    expect(inFeed()).toHaveLength(22);
    offline = false;
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByTestId("next-page-error")).toBeNull());
  });
});
