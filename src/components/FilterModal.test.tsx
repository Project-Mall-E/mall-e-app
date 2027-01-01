import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import FilterModal from "./FilterModal";
import { Providers } from "../testUtils";

const DEFAULT_STORES = ["Nike", "Zara", "Gap"];
let mockStores: string[];

jest.mock("../hooks/useStores", () => ({
  useStores: () => ({ stores: mockStores, loading: false, error: null, refetch: jest.fn() }),
}));

const KEY = "@mall_e_user_data";

const renderModal = async (
  selected: string[],
  onChange = jest.fn(),
  subscribed = ["Nike", "Zara", "Gap"],
  showSubscribedOnly = true,
) => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({
      subscribedStores: subscribed,
      favorites: [],
      lists: [],
      favoritesNewestFirst: true,
    }),
  );
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 400, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <FilterModal
        visible
        onClose={jest.fn()}
        selectedStores={selected}
        onStoresChange={onChange}
        showSubscribedOnly={showSubscribedOnly}
      />
    </SafeAreaProvider>,
    { wrapper: Providers },
  );
  await act(async () => {});
  return onChange;
};

beforeEach(async () => {
  mockStores = DEFAULT_STORES;
  await AsyncStorage.clear();
});

describe("FilterModal reset", () => {
  it("has one reset action and no Show All or Clear Filters", async () => {
    await renderModal(["Nike"]);
    expect(screen.getByText("Reset")).toBeTruthy();
    expect(screen.queryByText("Show All")).toBeNull();
    expect(screen.queryByText("Clear Filters")).toBeNull();
  });

  it("reset clears the selection so the feed shows every followed store", async () => {
    const onChange = await renderModal(["Nike"]);
    await fireEvent.press(screen.getByText("Reset"));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("reset is disabled when no filter is applied", async () => {
    const onChange = await renderModal([]);
    await fireEvent.press(screen.getByText("Reset"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows how many stores match", async () => {
    await renderModal(["Nike", "Zara"]);
    expect(screen.getByText("2 of 3 stores selected")).toBeTruthy();
  });

  it("counts every store when nothing is selected", async () => {
    await renderModal([]);
    expect(screen.getByText("3 of 3 stores selected")).toBeTruthy();
  });
});

const BOTTOM_INSET = 34;

describe("FilterModal", () => {
  it("lifts the Apply button above the bottom system inset", async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 400, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom: BOTTOM_INSET },
        }}
      >
        <FilterModal
          visible
          onClose={() => {}}
          selectedStores={[]}
          onStoresChange={() => {}}
        />
      </SafeAreaProvider>,
      { wrapper: Providers },
    );
    let node = screen.getByText(/^Apply/).parent;
    while (
      node &&
      StyleSheet.flatten(node.props.style)?.marginBottom === undefined
    ) {
      node = node.parent;
    }
    expect(StyleSheet.flatten(node?.props.style).marginBottom).toBe(
      16 + BOTTOM_INSET,
    );
  });

  it("counts a selected store that the Subscribed stores only switch hides", async () => {
    await renderModal(["Nike", "Zara"], jest.fn(), ["Nike"], false);
    await fireEvent(screen.getByRole("switch"), "valueChange", true);
    expect(screen.getByText("Apply (2)")).toBeTruthy();
    expect(screen.getByText("2 stores selected")).toBeTruthy();
  });

  it("keeps N of M when every selected store is visible with the switch on", async () => {
    await renderModal(["Nike"], jest.fn(), ["Nike", "Gap"], false);
    await fireEvent(screen.getByRole("switch"), "valueChange", true);
    expect(screen.getByText("1 of 2 stores selected")).toBeTruthy();
  });

  it("drops the N of M form when a hidden store makes N equal M by coincidence", async () => {
    await renderModal(["Zara"], jest.fn(), ["Nike"], false);
    await fireEvent(screen.getByRole("switch"), "valueChange", true);
    expect(screen.getByText("1 store selected")).toBeTruthy();
  });
});

describe("FilterModal store check boxes", () => {
  it("with no filter, a tap unchecks only that store", async () => {
    const onChange = await renderModal([]);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Zara, following" }));
    expect(onChange).toHaveBeenCalledWith(["Nike", "Gap"]);
  });

  it("keeps the hidden stores selected when the switch shows followed stores only", async () => {
    const onChange = await renderModal([], jest.fn(), ["Nike"], false);
    await fireEvent(screen.getByRole("switch"), "valueChange", true);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Nike, following" }));
    expect(onChange).toHaveBeenCalledWith(["Zara", "Gap"]);
  });

  it("goes back to no filter when the last checked store is unchecked", async () => {
    const onChange = await renderModal(["Gap"]);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Gap, following" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("goes back to no filter when the last unchecked store is checked", async () => {
    const onChange = await renderModal(["Nike", "Gap"]);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Zara, following" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("shows every store checked again after Reset", async () => {
    const Harness = () => {
      const [selected, setSelected] = React.useState<string[]>([]);
      return <FilterModal visible onClose={jest.fn()} selectedStores={selected} onStoresChange={setSelected} />;
    };
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 400, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <Harness />
      </SafeAreaProvider>,
      { wrapper: Providers },
    );
    await fireEvent.press(screen.getByRole("checkbox", { name: "Zara" }));
    expect(screen.getByRole("checkbox", { name: "Zara" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Nike" })).toBeChecked();
    expect(screen.getByText("2 of 3 stores selected")).toBeTruthy();
    expect(screen.getByText("Apply (2)")).toBeTruthy();

    await fireEvent.press(screen.getByText("Reset"));
    expect(screen.getByRole("checkbox", { name: "Zara" })).toBeChecked();
    expect(screen.getByText("3 of 3 stores selected")).toBeTruthy();
    expect(screen.getByText("Apply")).toBeTruthy();
  });
});

describe("FilterModal store order", () => {
  // "oldnavy" shows as "Old Navy", which sorts before "Oldham" although the stored name does not.
  const STORED = ["stevemadden", "Oldham", "puma", "oldnavy", "Skims", "JohnnieO"];
  const rowNames = () =>
    screen.getAllByRole("checkbox").map((row) => row.props.accessibilityLabel.replace(", following", ""));

  beforeEach(() => {
    mockStores = STORED;
  });

  it("lists every store from A to Z by the name the user sees", async () => {
    await renderModal([], jest.fn(), ["puma"], false);
    expect(rowNames()).toEqual(["johnnie-O", "Old Navy", "Oldham", "Puma", "Skims", "Steve Madden"]);
    expect(mockStores).toEqual(["stevemadden", "Oldham", "puma", "oldnavy", "Skims", "JohnnieO"]);
  });

  it("keeps A to Z order with Subscribed stores only on and off", async () => {
    await renderModal([], jest.fn(), ["stevemadden", "puma", "oldnavy"], false);
    await fireEvent(screen.getByRole("switch"), "valueChange", true);
    expect(rowNames()).toEqual(["Old Navy", "Puma", "Steve Madden"]);
    await fireEvent(screen.getByRole("switch"), "valueChange", false);
    expect(rowNames()).toEqual(["johnnie-O", "Old Navy", "Oldham", "Puma", "Skims", "Steve Madden"]);
  });
});
