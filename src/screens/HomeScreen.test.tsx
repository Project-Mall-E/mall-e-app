import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import HomeScreen from "./HomeScreen";
import { Providers } from "../testUtils";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock("../hooks/useProducts", () => ({
  useProducts: () => ({
    searchProducts: () => [],
    getAllStores: () => [],
    loading: false,
    refreshing: false,
    refreshProducts: jest.fn(),
    products: [],
  }),
}));

describe("HomeScreen header", () => {
  it('shows the Mall-E logo in place of the text "Home"', async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    expect(screen.getAllByLabelText("Mall-E").length).toBeGreaterThan(0);
    expect(screen.getByText("BETA")).toBeTruthy();
    expect(screen.queryByText("Home")).toBeNull();
    expect(screen.getByPlaceholderText("Search your stores")).toBeTruthy();
  });

  it("keeps the header outside the list and keeps search working after a scroll", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    const header = screen.getByTestId("home-sticky-header");
    expect(header).toBeTruthy();
    expect(screen.getByTestId("home-header-mark")).toBeTruthy();
    await fireEvent.scroll(await screen.findByText("No products found"), { nativeEvent: { contentOffset: { y: 200 } } });
    const input = screen.getByPlaceholderText("Search your stores");
    await fireEvent.changeText(input, "shoes");
    expect(screen.getByPlaceholderText("Search your stores").props.value).toBe("shoes");
    await fireEvent.press(screen.getAllByLabelText("Clear search")[0]);
    expect(screen.getByPlaceholderText("Search your stores").props.value).toBe("");
  });

  it("still shows the empty message below the header", async () => {
    await render(<HomeScreen />, { wrapper: Providers });
    expect(await screen.findByText("No products found")).toBeTruthy();
  });
});

describe("HomeScreen empty state", () => {
  it("sends Discover stores to the Stores screen", async () => {
    await AsyncStorage.setItem(
      "@mall_e_user_data",
      JSON.stringify({ subscribedStores: [], favorites: [], lists: [], favoritesNewestFirst: true })
    );
    await render(<HomeScreen />, { wrapper: Providers });
    await fireEvent.press(await screen.findByText("Discover stores"));
    expect(mockNavigate).toHaveBeenCalledWith("Stores");
  });
});
