import { favoriteLabel, ADD_TO_LIST_LABEL, OPEN_IN_STORE_LABEL } from './productActions';

describe('productActions', () => {
  it('labels the favorite control by state', () => {
    expect(favoriteLabel(false)).toBe('Favorite');
    expect(favoriteLabel(true)).toBe('Favorited');
  });

  it('has fixed labels for the other controls', () => {
    expect(ADD_TO_LIST_LABEL).toBe('Add to list');
    expect(OPEN_IN_STORE_LABEL).toBe('Open in store');
  });
});
