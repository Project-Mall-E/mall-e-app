import React from "react";
import { render, screen } from "@testing-library/react-native";
import HomeScreen from "./HomeScreen";
import { Providers } from "../testUtils";

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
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
    expect(screen.getByLabelText("Mall-E")).toBeTruthy();
    expect(screen.getByText("BETA")).toBeTruthy();
    expect(screen.queryByText("Home")).toBeNull();
    expect(screen.getByPlaceholderText("Search your stores")).toBeTruthy();
  });
});
