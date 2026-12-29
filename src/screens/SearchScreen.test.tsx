import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Toast from "react-native-toast-message";
import SearchScreen from "./SearchScreen";
import { Providers } from "../testUtils";
import { supabase } from "../lib/supabase";
import { SEARCH_PAGE_SIZE } from "../utils/searchFilters";

jest.mock("react-native-toast-message", () => ({ __esModule: true, default: { show: jest.fn() } }));

let mockParams: { tag?: string } | undefined;
const mockSetParams = jest.fn((next: { tag?: string }) => {
  mockParams = next;
});
jest.mock("@react-navigation/native", () => {
  const navigation = { navigate: jest.fn(), setParams: (next: { tag?: string }) => mockSetParams(next) };
  return { useNavigation: () => navigation, useRoute: () => ({ params: mockParams }) };
});
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let mockProfile: object | null = null;
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, profile: mockProfile, refreshProfile: jest.fn() }),
}));

const rpc = supabase.rpc as jest.Mock;

const row = (n: number) => ({
  id: n,
  rank: 0,
  store: "Zara",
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

let products: unknown[] = [];

beforeEach(async () => {
  rpc.mockReset();
  mockProfile = null;
  mockParams = undefined;
  mockSetParams.mockClear();
  products = [row(1)];
  await AsyncStorage.clear();
  rpc.mockImplementation((name: string) => {
    if (name === "search_catalog_facets") return Promise.resolve({ data: [], error: null });
    if (name === "search_catalog" || name === "shuffled_products_by_store") return Promise.resolve({ data: products, error: null });
    return Promise.resolve({ data: [], error: null });
  });
  (supabase.from as jest.Mock).mockImplementation(() => ({ select: () => Promise.resolve({ data: [], error: null }) }));
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const productCalls = () =>
  rpc.mock.calls.filter(c => c[0] === "search_catalog" || c[0] === "shuffled_products_by_store");
const lastArgs = () => productCalls()[productCalls().length - 1][1];

const mensProfile = {
  gender_preference: "mens",
  category_preferences: ["tops"],
  price_min: null,
  price_max: 80,
  onboarded_at: "x",
};

describe("SearchScreen profile defaults", () => {
  it("shows no chips and the Discovery section for a user with no profile values", async () => {
    // A new install follows one shop by default; this user has unfollowed it.
    await AsyncStorage.setItem("@mall_e_user_data", JSON.stringify({ subscribedStores: [], favorites: [], lists: [], favoritesNewestFirst: true }));
    await render(<SearchScreen />, { wrapper: Providers });
    expect(await screen.findByText("New Items")).toBeTruthy();
    expect(screen.queryByTestId("search-filter-chips")).toBeNull();
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
  });

  it("starts with the profile as chips and searches with them", async () => {
    mockProfile = mensProfile;
    await render(<SearchScreen />, { wrapper: Providers });
    expect(await screen.findByLabelText("Men's, tap to remove")).toBeTruthy();
    expect(screen.getByLabelText("Tops, tap to remove")).toBeTruthy();
    expect(screen.getByLabelText("Under $80, tap to remove")).toBeTruthy();
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jacket");
    await screen.findByText("Item 1");
    expect(lastArgs()).toEqual(expect.objectContaining({ q: "jacket", gender: "mens", category: "tops", price_max: 80 }));
  });

  it("removes a chip in one tap and searches again; Reset to my profile brings it back", async () => {
    mockProfile = mensProfile;
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jacket");
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Men's, tap to remove"));
    await screen.findByLabelText("Reset to my profile");
    expect(screen.queryByLabelText("Men's, tap to remove")).toBeNull();
    await waitFor(() => expect(lastArgs().gender).toBeNull());
    await fireEvent.press(screen.getByLabelText("Reset to my profile"));
    expect(await screen.findByLabelText("Men's, tap to remove")).toBeTruthy();
    await waitFor(() => expect(lastArgs().gender).toBe("mens"));
    expect(screen.queryByLabelText("Reset to my profile")).toBeNull();
  });

  it("Clear all removes every default and searches the whole catalog", async () => {
    mockProfile = mensProfile;
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jacket");
    await screen.findByText("Item 1");
    await fireEvent.press(screen.getByLabelText("Clear all filters"));
    expect(screen.queryByTestId("search-filter-chips")).toBeTruthy(); // only the Reset button is left
    expect(screen.queryByLabelText("Men's, tap to remove")).toBeNull();
    await waitFor(() =>
      expect(lastArgs()).toEqual(
        expect.objectContaining({ gender: null, category: null, price_min: null, price_max: null, stores: null })
      )
    );
    expect(screen.getByLabelText("Reset to my profile")).toBeTruthy();
  });

  it("offers Search all genders when the defaults find nothing, and runs the search again", async () => {
    mockProfile = mensProfile;
    products = [];
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "dress");
    const action = await screen.findByText("Search all genders");
    products = [row(5)];
    await fireEvent.press(action);
    expect(await screen.findByText("Item 5")).toBeTruthy();
    await waitFor(() => expect(lastArgs().gender).toBeNull());
    expect(lastArgs().category).toBe("tops");
  });

  it("offers Clear filters when the defaults hold no gender", async () => {
    mockProfile = { ...mensProfile, gender_preference: null };
    products = [];
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "dress");
    expect(await screen.findByText("Clear filters")).toBeTruthy();
    expect(screen.queryByText("Search all genders")).toBeNull();
  });

  it("does not offer Search all genders on the Stores tab, where gender does not apply", async () => {
    mockProfile = mensProfile;
    products = [];
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "zzzz");
    await screen.findByText("Search all genders");
    await fireEvent.press(screen.getByText("Stores"));
    expect(await screen.findByText('No stores match "zzzz"')).toBeTruthy();
    expect(screen.queryByText("Search all genders")).toBeNull();
  });

  it("offers Clear search on the Stores tab, even with filters active", async () => {
    mockProfile = mensProfile;
    products = [];
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jeans");
    await fireEvent.press(await screen.findByText("Stores"));
    expect(await screen.findByText('No stores match "jeans"')).toBeTruthy();
    expect(screen.getByText("Check the spelling or try a different word.")).toBeTruthy();
    expect(screen.queryByText("Clear filters")).toBeNull();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(screen.getByPlaceholderText("Search all stores").props.value).toBe("");
    // The filters stay; only the words are cleared.
    expect(screen.getByLabelText("Men's, tap to remove")).toBeTruthy();
  });
});

describe("SearchScreen search error", () => {
  it("runs the same search again on Retry, keeping the words and the filters", async () => {
    mockProfile = mensProfile;
    let failing = true;
    rpc.mockImplementation((name: string) => {
      if (name !== "search_catalog") return Promise.resolve({ data: [], error: null });
      return Promise.resolve(failing ? { data: null, error: new Error("offline") } : { data: [row(7)], error: null });
    });
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jacket");
    const retry = await screen.findByRole("button", { name: "Retry" });
    const failed = lastArgs();
    const calls = productCalls().length;
    failing = false;
    await fireEvent.press(retry);
    expect(await screen.findByText("Item 7")).toBeTruthy();
    expect(productCalls().length).toBe(calls + 1);
    expect(lastArgs()).toEqual(failed);
    expect(lastArgs()).toMatchObject({ q: "jacket", gender: "mens", category: "tops", price_max: 80 });
    expect(screen.getByDisplayValue("jacket")).toBeTruthy();
    expect(screen.getByLabelText("Men's, tap to remove")).toBeTruthy();
    expect(screen.queryByText("Search could not load")).toBeNull();
  });

  it("loads the store names again on Retry when they failed with the search", async () => {
    let failing = true;
    rpc.mockImplementation((name: string) => {
      if (name !== "search_catalog") return Promise.resolve({ data: [], error: null });
      return Promise.resolve(failing ? { data: null, error: new Error("offline") } : { data: [row(7)], error: null });
    });
    const from = jest.spyOn(supabase, "from").mockImplementation(((table: string) => ({
      select: () =>
        Promise.resolve(
          table === "stores" && !failing
            ? { data: [{ name: "zara", domain: "zara.com" }], error: null }
            : { data: null, error: new Error("offline") }
        ),
    })) as never);
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "zara");
    const retry = await screen.findByRole("button", { name: "Retry" });
    failing = false;
    await fireEvent.press(retry);
    expect(await screen.findByText("Stores (1)")).toBeTruthy();
    from.mockRestore();
  });
});

describe("SearchScreen Stores tab when the store names fail", () => {
  it("shows an error with Retry, not No stores match, and Retry lists the store", async () => {
    let failing = true;
    jest.spyOn(supabase, "from").mockImplementation((() => ({
      select: () =>
        Promise.resolve(
          failing
            ? { data: null, error: new Error("offline") }
            : { data: [{ name: "zara", domain: "zara.com" }], error: null }
        ),
    })) as never);
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "zara");
    await fireEvent.press(screen.getByText("Stores"));
    expect(await screen.findByText("Stores could not load")).toBeTruthy();
    expect(screen.queryByText('No stores match "zara"')).toBeNull();
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Stores (1)")).toBeTruthy();
  });
});

describe("SearchScreen opened from a tag", () => {
  it("searches for a garment tag as text and clears it with the search field", async () => {
    mockProfile = mensProfile;
    mockParams = { tag: "Tops" };
    await render(<SearchScreen />, { wrapper: Providers });
    expect(await screen.findByDisplayValue("tops")).toBeTruthy();
    await waitFor(() => expect(lastArgs()).toMatchObject({ q: "tops", gender: null, category: null, price_max: null, stores: null }));
    expect(mockSetParams).toHaveBeenCalledWith({ tag: undefined });
    await fireEvent.press(screen.getByLabelText("Clear search"));
    expect(screen.queryByDisplayValue("tops")).toBeNull();
  });

  it("applies a gender tag as a filter the user can remove", async () => {
    mockParams = { tag: "Womens" };
    await render(<SearchScreen />, { wrapper: Providers });
    await waitFor(() => expect(lastArgs()).toMatchObject({ q: "", gender: "womens", stores: null }));
    await fireEvent.press(screen.getByLabelText("Women's, tap to remove"));
    expect(screen.queryByLabelText("Women's, tap to remove")).toBeNull();
  });

  it("applies the same tag again after the user removed it", async () => {
    mockParams = { tag: "Dresses" };
    const view = await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.press(await screen.findByLabelText("Clear search"));
    await view.rerender(<SearchScreen />);
    mockParams = { tag: "Dresses" };
    await view.rerender(<SearchScreen />);
    expect(await screen.findByDisplayValue("dresses")).toBeTruthy();
  });
});

describe("SearchScreen discovery loading", () => {
  // A search page asks for 40 products; the discovery load asks each store for its share of 150.
  const discoveryCalls = () => productCalls().filter(c => c[1].page_size !== SEARCH_PAGE_SIZE);
  const storedUser = (subscribedStores: string[]) =>
    AsyncStorage.setItem("@mall_e_user_data", JSON.stringify({ subscribedStores, favorites: [], lists: [], favoritesNewestFirst: true }));

  beforeEach(() => {
    (supabase.from as jest.Mock).mockImplementation(() => ({
      select: () => Promise.resolve({ data: [{ name: "Zara" }, { name: "Gap" }], error: null }),
    }));
  });

  it("sends no discovery request with a followed store, then loads with a skeleton when the filters are cleared", async () => {
    await storedUser(["Zara"]);
    await render(<SearchScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(discoveryCalls()).toHaveLength(0);

    let answer: () => void = () => {};
    const held = new Promise<void>(resolve => { answer = resolve; });
    rpc.mockImplementation((name: string) =>
      name === "shuffled_products_by_store" ? held.then(() => ({ data: products, error: null })) : Promise.resolve({ data: [], error: null })
    );
    await fireEvent.press(screen.getByLabelText("Clear all filters"));
    expect((await screen.findAllByTestId("discovery-skeleton")).length).toBeGreaterThan(0);
    await waitFor(() => expect(discoveryCalls()).toHaveLength(1));
    expect(discoveryCalls()[0][1].page_size).toBe(75);
    await act(async () => answer());
    await waitFor(() => expect(screen.queryAllByTestId("discovery-skeleton")).toHaveLength(0));
  });

  it("sends no discovery request when opened from a tag by a user who follows nothing", async () => {
    await storedUser([]);
    mockParams = { tag: "Womens" };
    await render(<SearchScreen />, { wrapper: Providers });
    await waitFor(() => expect(lastArgs()).toMatchObject({ gender: "womens" }));
    expect(discoveryCalls()).toHaveLength(0);
  });
});

describe("SearchScreen size filter", () => {
  const counts = [
    { facet: "size", value: "shoe-women:8", n: 3 },
    { facet: "category", value: "shoes", n: 3 },
    { facet: "gender", value: "mens", n: 1 },
  ];
  const lastSearch = () =>
    rpc.mock.calls.filter(c => c[0] === "shuffled_products_by_store" || c[0] === "search_catalog").slice(-1)[0][1];

  const chooseShoeSize = async () => {
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.press(screen.getByLabelText("Category filter"));
    await fireEvent.press(await screen.findByText("Shoes (3)"));
    await fireEvent.press(screen.getByLabelText("Size filter"));
    await fireEvent.press(await screen.findByText("8 (3)"));
  };

  beforeEach(() => {
    mockProfile = { gender_preference: "womens" };
    rpc.mockImplementation((name: string) =>
      Promise.resolve({ data: name === "search_catalog_facets" ? counts : products, error: null }),
    );
  });

  it("names the size in the empty state and removes only the size filter", async () => {
    products = [];
    await chooseShoeSize();
    expect(await screen.findByText("No products match Women's shoe 8")).toBeTruthy();
    await fireEvent.press(screen.getByText("Remove size filter"));
    await waitFor(() => expect(lastSearch()).not.toHaveProperty("sizes"));
    expect(lastSearch()).toMatchObject({ gender: "womens", category: "shoes" });
  });

  it("drops the shoe size when the category is removed", async () => {
    await chooseShoeSize();
    await waitFor(() => expect(lastSearch()).toHaveProperty("sizes"));
    await fireEvent.press(screen.getByLabelText("Shoes, tap to remove"));
    await waitFor(() => expect(lastSearch()).not.toHaveProperty("sizes"));
    expect(screen.queryByTestId("size-notice")).toBeNull();
  });
});

describe("SearchScreen with saved sizes", () => {
  const profile = {
    ...mensProfile,
    category_preferences: [],
    price_max: null,
    shopping_for: ["mens"],
    size_preferences: { mens: { ranges: ["big-tall"], tops: ["letter:4xl"] } },
  };
  const saved = {
    gender: null,
    genders: ["mens"],
    size_ranges: ["big-tall"],
    sizes: [{ section: "mens", sizes: ["letter:4xl"] }],
    match_mode: "prefer",
  };

  it("searches with the sizes, shows all on a tap, and resets", async () => {
    mockProfile = profile;
    await render(<SearchScreen />, { wrapper: Providers });
    await screen.findByText("Item 1");
    expect(lastArgs()).toEqual(expect.objectContaining(saved));
    await fireEvent.press(screen.getByLabelText("Your sizes, tap to show all sizes"));
    await waitFor(() => expect(lastArgs().sizes).toBeUndefined());
    expect(lastArgs().size_ranges).toBeUndefined();
    await fireEvent.press(screen.getByLabelText("Reset to my profile"));
    await waitFor(() => expect(lastArgs()).toEqual(expect.objectContaining(saved)));
  });

  it("says when few match and gives a reason when none do", async () => {
    mockProfile = profile;
    products = [{ ...row(1), match_level: 1 }];
    await render(<SearchScreen />, { wrapper: Providers });
    expect(
      await screen.findByText("No products are known to come in your sizes. These have no size information."),
    ).toBeTruthy();
    products = [];
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jacket");
    expect(await screen.findByText('No results for "jacket" in your sizes')).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show all sizes" })).toBeTruthy();
  });
});

describe("SearchScreen when the next page fails", () => {
  it("keeps the results, ends them with a message, and appends the page on Retry", async () => {
    let offline = false;
    rpc.mockImplementation((name: string, args: { cursor_id?: number }) => {
      if (name !== "search_catalog") return Promise.resolve({ data: [], error: null });
      if (offline) return Promise.resolve({ data: null, error: new Error("offline") });
      const data = args.cursor_id ? [row(999)] : Array.from({ length: SEARCH_PAGE_SIZE }, (_, i) => row(i + 1));
      return Promise.resolve({ data, error: null });
    });
    await render(<SearchScreen />, { wrapper: Providers });
    await fireEvent.changeText(screen.getByPlaceholderText("Search all stores"), "jacket");
    const [first] = await screen.findAllByLabelText(/Item \d+/);
    offline = true;
    await fireEvent(first, "endReached");
    expect(await screen.findByText(/Could not load more products/)).toBeTruthy();
    expect(screen.getAllByLabelText(/Item \d+/).length).toBeGreaterThan(0);
    offline = false;
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByTestId("next-page-error")).toBeNull());
    expect(productCalls()[productCalls().length - 1][1].cursor_id).toBe(SEARCH_PAGE_SIZE);
  });
});

describe("SearchScreen discovery rows when the load fails", () => {
  let offline = false;

  beforeEach(async () => {
    offline = false;
    (Toast.show as jest.Mock).mockClear();
    await AsyncStorage.setItem("@mall_e_user_data", JSON.stringify({ subscribedStores: [], favorites: [], lists: [], favoritesNewestFirst: true }));
    rpc.mockImplementation((name: string) => {
      if (name !== "shuffled_products_by_store") return Promise.resolve({ data: [], error: null });
      if (offline) return Promise.resolve({ data: null, error: new Error("offline") });
      return Promise.resolve({ data: products, error: null });
    });
  });

  const tiles = () => screen.getAllByLabelText(/^Item \d+$/).map(t => t.props.accessibilityLabel);
  const pullToRefresh = () =>
    act(async () => {
      await screen.getByTestId("search-discovery").props.refreshControl.props.onRefresh();
    });

  it("keeps the rows in the same order and says that the refresh failed", async () => {
    products = Array.from({ length: 8 }, (_, i) => row(i + 1));
    await render(<SearchScreen />, { wrapper: Providers });
    await screen.findAllByText("Item 1");
    const before = tiles();
    offline = true;
    await pullToRefresh();
    expect(tiles()).toEqual(before);
    expect(Toast.show).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error", text1: "Could not refresh", position: "bottom" })
    );
    expect(screen.queryByText(/No products yet/)).toBeNull();
    expect(screen.queryByText("Products could not load")).toBeNull();
  });

  it("says nothing after a refresh that works", async () => {
    await render(<SearchScreen />, { wrapper: Providers });
    await screen.findAllByText("Item 1");
    products = [row(2)];
    await pullToRefresh();
    expect((await screen.findAllByText("Item 2")).length).toBeGreaterThan(0);
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it("shows that the first load failed, with a Retry button that loads the rows", async () => {
    offline = true;
    await render(<SearchScreen />, { wrapper: Providers });
    expect(await screen.findByText("Products could not load")).toBeTruthy();
    expect(screen.queryByText(/No products yet/)).toBeNull();
    expect(screen.queryByText("New Items")).toBeNull();
    expect(Toast.show).not.toHaveBeenCalled();
    offline = false;
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect((await screen.findAllByText("Item 1")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Products could not load")).toBeNull();
  });

  it("says there are no products only when the server answered with none", async () => {
    products = [];
    await render(<SearchScreen />, { wrapper: Providers });
    expect((await screen.findAllByText("No products yet. Pull to refresh.")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Products could not load")).toBeNull();
  });
});
