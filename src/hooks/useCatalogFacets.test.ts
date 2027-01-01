import { renderHook, act, waitFor } from '@testing-library/react-native';
import { FALLBACK_GENDERS, useCatalogFacets } from './useCatalogFacets';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
const mockReport = jest.fn();
jest.mock('../lib/errorReporting', () => ({ reportError: (...args: unknown[]) => mockReport(...args) }));

const answer = (categories: string[], genders: string[] = []) => ({
  data: [
    ...categories.map((value, i) => ({ facet: 'category', value, n: i + 1 })),
    ...genders.map((value, i) => ({ facet: 'gender', value, n: i + 10 })),
  ],
  error: null,
});
const failure = { message: 'offline' };
const offline = { data: null, error: failure };
const values = (options: { value: string }[]) => options.map((o) => o.value);
const start = (enabled?: boolean) =>
  renderHook(({ on }: { on?: boolean }) => useCatalogFacets(on), { initialProps: { on: enabled } });

beforeEach(() => {
  mockRpc.mockReset();
  mockReport.mockReset();
});

describe('useCatalogFacets', () => {
  it('is loading, with the fallback genders, until the answer comes', async () => {
    mockRpc.mockReturnValue(new Promise(() => {}));
    const { result } = await start();
    expect(result.current).toMatchObject({ loading: true, failed: false, categories: [], genders: FALLBACK_GENDERS });
  });

  it('gives the categories and genders of the answer', async () => {
    mockRpc.mockResolvedValue(answer(['tops', 'shoes'], ['womens']));
    const { result } = await start();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(values(result.current.categories)).toEqual(['tops', 'shoes']);
    expect(values(result.current.genders)).toEqual(['womens']);
    expect(result.current.failed).toBe(false);
    expect(mockReport).not.toHaveBeenCalled();
  });

  it('keeps the fallback genders, and does not fail, when the answer has nothing', async () => {
    mockRpc.mockResolvedValue(answer([]));
    const { result } = await start();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ failed: false, categories: [], genders: FALLBACK_GENDERS });
  });

  const thrown = new Error('network');
  it.each([
    ['an error answer', () => mockRpc.mockResolvedValue(offline), failure],
    ['a thrown error', () => mockRpc.mockRejectedValue(thrown), thrown],
  ])('says it failed and reports %s', async (_case, arrange, error) => {
    arrange();
    const { result } = await start();
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current).toMatchObject({ loading: false, categories: [], genders: FALLBACK_GENDERS });
    expect(mockReport.mock.calls).toEqual([['search_catalog_facets RPC failed', error]]);
  });

  it('asks again on retry, and is loading while it does', async () => {
    mockRpc.mockResolvedValueOnce(offline);
    const { result } = await start();
    await waitFor(() => expect(result.current.failed).toBe(true));
    let respond: (value: unknown) => void = () => {};
    mockRpc.mockReturnValueOnce(new Promise((resolve) => { respond = resolve; }));
    await act(async () => result.current.retry());
    expect(result.current).toMatchObject({ loading: true, failed: false });
    await act(async () => respond(answer(['tops'])));
    expect(result.current).toMatchObject({ loading: false, failed: false });
    expect(values(result.current.categories)).toEqual(['tops']);
  });

  it('does not ask while it is off', async () => {
    const { result } = await start(false);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ loading: false, failed: false });
  });

  it('keeps an answer when it is turned off and on again', async () => {
    mockRpc.mockResolvedValue(answer(['tops']));
    const { result, rerender } = await start(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await rerender({ on: false });
    await rerender({ on: true });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(values(result.current.categories)).toEqual(['tops']);
  });

  it('asks again when it is turned on after a failure', async () => {
    mockRpc.mockResolvedValueOnce(offline).mockResolvedValueOnce(answer(['shoes']));
    const { result, rerender } = await start(true);
    await waitFor(() => expect(result.current.failed).toBe(true));
    await rerender({ on: false });
    await rerender({ on: true });
    await waitFor(() => expect(values(result.current.categories)).toEqual(['shoes']));
    expect(result.current.failed).toBe(false);
  });

  it('asks again when it was turned off before the answer came', async () => {
    mockRpc.mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce(answer(['bags']));
    const { result, rerender } = await start(true);
    await rerender({ on: false });
    await rerender({ on: true });
    await waitFor(() => expect(values(result.current.categories)).toEqual(['bags']));
    expect(result.current.loading).toBe(false);
  });
});
