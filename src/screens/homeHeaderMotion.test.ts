import {
  collapseProgress,
  COLLAPSE_RANGE,
  HEADER_COLLAPSED_HEIGHT,
  HEADER_FULL_HEIGHT,
} from "./homeHeaderMotion";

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
  it("collapsed header is 56 px and shorter than the full one", () => {
    expect(HEADER_COLLAPSED_HEIGHT).toBe(56);
    expect(HEADER_FULL_HEIGHT).toBeGreaterThan(HEADER_COLLAPSED_HEIGHT);
  });
});
