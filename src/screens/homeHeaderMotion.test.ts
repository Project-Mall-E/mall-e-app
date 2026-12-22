import { collapseProgress, headerHeights, COLLAPSE_RANGE } from "./homeHeaderMotion";

describe("collapseProgress", () => {
  it("is 0 at the top and for overscroll above it", () => {
    expect(collapseProgress(0)).toBe(0);
    expect(collapseProgress(-40)).toBe(0);
  });
  it("follows the scroll position inside the range", () => {
    expect(collapseProgress(COLLAPSE_RANGE / 2)).toBeCloseTo(0.5);
  });
  it("stops at 1 past the range", () => {
    expect(collapseProgress(COLLAPSE_RANGE)).toBe(1);
    expect(collapseProgress(COLLAPSE_RANGE * 10)).toBe(1);
  });
});

describe("headerHeights", () => {
  it("hides only the 52 px logo row and keeps the tabs", () => {
    expect(headerHeights(false)).toEqual({ full: 97, collapsed: 45 });
  });
  it("keeps the filter row when it shows", () => {
    expect(headerHeights(true)).toEqual({ full: 141, collapsed: 89 });
  });
});
