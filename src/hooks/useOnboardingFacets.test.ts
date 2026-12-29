import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useOnboardingFacets } from './useOnboardingFacets';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

const answer = (categories: { value: string; count: number }[]) =>
  ({ data: categories.map((c) => ({ facet: 'category', value: c.value, n: c.count })), error: null });
const offline = { data: null, error: { message: 'offline' } };

beforeEach(() => {
  mockRpc.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('useOnboardingFacets', () => {
  it('is loading until the answer comes', async () => {
    mockRpc.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useOnboardingFacets());
    expect(result.current).toMatchObject({ loading: true, failed: false, categories: [] });
  });

  it.each([
    ['an error answer', () => mockRpc.mockResolvedValue(offline)],
    ['a thrown error', () => mockRpc.mockRejectedValue(new Error('network'))],
  ])('says it failed after %s', async (_case, arrange) => {
    arrange();
    const { result } = await renderHook(() => useOnboardingFacets());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current).toMatchObject({ loading: false, categories: [] });
  });

  it('does not say it failed when there are no categories', async () => {
    mockRpc.mockResolvedValue(answer([]));
    const { result } = await renderHook(() => useOnboardingFacets());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ failed: false, categories: [] });
  });

  it('asks again on retry', async () => {
    mockRpc.mockResolvedValueOnce(offline).mockResolvedValueOnce(answer([{ value: 'tops', count: 7 }]));
    const { result } = await renderHook(() => useOnboardingFacets());
    await waitFor(() => expect(result.current.failed).toBe(true));
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.categories).toEqual([{ value: 'tops', count: 7 }]));
    expect(result.current).toMatchObject({ loading: false, failed: false });
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });
});
