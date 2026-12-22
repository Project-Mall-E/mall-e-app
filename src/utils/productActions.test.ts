import { ADD_TO_LIST_LABEL, OPEN_IN_STORE_LABEL } from './productActions';

describe('productActions', () => {
  it('has fixed labels', () => {
    expect(ADD_TO_LIST_LABEL).toBe('Add to list');
    expect(OPEN_IN_STORE_LABEL).toBe('Open in store');
  });
});
