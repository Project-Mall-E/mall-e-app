import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useProductSizes } from './useProductSizes';

const mockRead = jest.fn();
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: (_c: string, link: string) => ({ maybeSingle: () => mockRead(link) }) }) }),
  },
}));
const mockReport = jest.fn();
jest.mock('../lib/errorReporting', () => ({ reportError: (...args: unknown[]) => mockReport(...args) }));

const found = (label: string) => ({
  data: { sizes: [{ label, system: 'letter', value: label, in_stock: true }], size_ranges: ['plus'] },
  error: null,
});
const labels = (sizes: { label: string }[]) => sizes.map((s) => s.label);
const start = (link = 'a') => renderHook(({ item }: { item: string }) => useProductSizes(item), { initialProps: { item: link } });

beforeEach(() => {
  mockRead.mockReset();
  mockReport.mockReset();
});

describe('useProductSizes', () => {
  const answered = { message: 'offline' };
  const thrown = new Error('network');
  it.each([
    ['an error answer', () => mockRead.mockResolvedValue({ data: null, error: answered }), answered],
    ['a thrown error', () => mockRead.mockRejectedValue(thrown), thrown],
  ])('says it failed and reports %s', async (_case, arrange, error) => {
    arrange();
    const { result } = await start();
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.loading).toBe(false);
    expect(result.current.sizes).toEqual([]);
    expect(mockReport.mock.calls).toEqual([['Could not read the sizes', error]]);
  });

  it.each([
    ['a product with no size data', { data: { sizes: null, size_ranges: null }, error: null }],
    ['a product that is not in the catalog', { data: null, error: null }],
  ])('does not say it failed for %s', async (_case, answer) => {
    mockRead.mockResolvedValue(answer);
    const { result } = await start();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.failed).toBe(false);
    expect(result.current.sizes).toEqual([]);
  });

  it('reads again on retry, and is loading while it does', async () => {
    mockRead.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    const { result } = await start();
    await waitFor(() => expect(result.current.failed).toBe(true));
    let answer: (value: unknown) => void = () => {};
    mockRead.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await act(async () => result.current.retry());
    expect(result.current).toMatchObject({ loading: true, failed: false });
    await act(async () => answer(found('M')));
    expect(result.current).toMatchObject({ loading: false, failed: false, ranges: ['plus'] });
    expect(labels(result.current.sizes)).toEqual(['M']);
  });

  it('ignores a failure that arrives for an earlier product', async () => {
    let first: (value: unknown) => void = () => {};
    mockRead.mockImplementation((link: string) =>
      link === 'a' ? new Promise((resolve) => { first = resolve; }) : Promise.resolve(found('XL')),
    );
    const { result, rerender } = await start('a');
    await rerender({ item: 'b' });
    await waitFor(() => expect(labels(result.current.sizes)).toEqual(['XL']));
    await act(async () => first({ data: null, error: { message: 'late' } }));
    expect(result.current.failed).toBe(false);
    expect(labels(result.current.sizes)).toEqual(['XL']);
  });

  it('does not show a failure of the last product while the next one loads', async () => {
    mockRead.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    const { result, rerender } = await start('a');
    await waitFor(() => expect(result.current.failed).toBe(true));
    mockRead.mockReturnValueOnce(new Promise(() => {}));
    await rerender({ item: 'b' });
    expect(result.current).toMatchObject({ loading: true, failed: false, sizes: [] });
  });
});
