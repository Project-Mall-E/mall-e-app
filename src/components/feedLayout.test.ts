import { feedSizes } from './feedLayout';

describe('feedSizes', () => {
  it('matches the design on a 390 wide phone', () => {
    const { large, small, full } = feedSizes(390);
    expect(large).toEqual({ width: 232, height: 388 });
    expect(small).toEqual({ width: 118, height: 176 });
    expect(full.width).toBe(358);
  });

  it.each([360, 412, 430])('fills the width inside the side margins at %i', width => {
    const { large, small } = feedSizes(width);
    expect(16 + large.width + 8 + small.width + 16).toBe(width);
  });
});
