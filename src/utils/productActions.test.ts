import { ADD_TO_LIST_LABEL } from './productActions';

describe('productActions', () => {
  it('has fixed labels', () => {
    expect(ADD_TO_LIST_LABEL).toBe('Add to list');
  });
});
