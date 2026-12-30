import { AppState, AppStateStatus } from 'react-native';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProvider, useUser } from './UserContext';
import { Providers, TEST_USER_ID, makeProduct, waitForSave } from '../testUtils';

const SHARED_KEY = '@mall_e_user_data';
const keyFor = (userId: string) => `${SHARED_KEY}:${userId}`;
const KEY = keyFor(TEST_USER_ID);

beforeEach(async () => {
  await AsyncStorage.clear();
});

const setup = async () => {
  const hook = await renderHook(() => useUser(), { wrapper: Providers });
  // Let the initial load from storage finish.
  await act(async () => {});
  return hook;
};

describe('UserContext', () => {
  it('follows and unfollows a store', async () => {
    const { result } = await setup();
    expect(result.current.subscribedStores).toEqual(['AmericanEagle']);

    await act(() => result.current.toggleStoreSubscription('Zara'));
    expect(result.current.subscribedStores).toEqual(['AmericanEagle', 'Zara']);

    await act(() => result.current.toggleStoreSubscription('AmericanEagle'));
    expect(result.current.subscribedStores).toEqual(['Zara']);
  });

  it('adds and removes a favorite', async () => {
    const { result } = await setup();
    const a = makeProduct(1);
    const b = makeProduct(2);

    await act(() => result.current.toggleFavorite(a));
    await act(() => result.current.toggleFavorite(b));
    expect(result.current.isFavorite(a)).toBe(true);
    // Newest first.
    expect(result.current.favorites.map((p) => p.item_link)).toEqual([b.item_link, a.item_link]);

    await act(() => result.current.toggleFavorite(a));
    expect(result.current.isFavorite(a)).toBe(false);
    expect(result.current.favorites).toEqual([b]);
  });

  it('creates and deletes a list', async () => {
    // createList uses Date.now() as the id, so give each call its own millisecond.
    let now = 1_700_000_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now++);
    const { result } = await setup();

    await act(() => result.current.createList('Summer'));
    await act(() => result.current.createList('Winter'));
    expect(result.current.lists.map((l) => l.name)).toEqual(['Summer', 'Winter']);

    const summerId = result.current.lists[0].id;
    await act(() => result.current.deleteList(summerId));
    expect(result.current.lists.map((l) => l.name)).toEqual(['Winter']);
    nowSpy.mockRestore();
  });

  it('adds a product to a list once and removes it', async () => {
    const { result } = await setup();
    const p = makeProduct(3);
    await act(() => result.current.createList('Gifts'));
    const id = result.current.lists[0].id;

    await act(() => result.current.addToList(id, p));
    await act(() => result.current.addToList(id, p));
    expect(result.current.lists[0].products).toEqual([p]);

    await act(() => result.current.removeFromList(id, p));
    expect(result.current.lists[0].products).toEqual([]);
  });

  it('loads saved data and keeps the saved favorites order', async () => {
    const a = makeProduct(1);
    const b = makeProduct(2);
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        subscribedStores: ['Nike'],
        favorites: [b, a],
        lists: [{ id: 'l1', name: 'Saved', products: [], createdAt: '2026-01-01T00:00:00.000Z' }],
        favoritesNewestFirst: true,
      })
    );

    const { result } = await setup();
    await waitFor(() => expect(result.current.subscribedStores).toEqual(['Nike']));
    expect(result.current.favorites).toEqual([b, a]);
    expect(result.current.lists.map((l) => l.name)).toEqual(['Saved']);
  });

  it('reverses favorites saved by an older version, once', async () => {
    const a = makeProduct(1);
    const b = makeProduct(2);
    await AsyncStorage.setItem(KEY, JSON.stringify({ subscribedStores: [], favorites: [a, b], lists: [] }));

    const { result } = await setup();
    await waitFor(() => expect(result.current.favorites).toEqual([b, a]));
    await waitForSave();
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) as string);
    expect(saved.favoritesNewestFirst).toBe(true);
    expect(saved.favorites).toEqual([b, a]);
  });

  it('saves changes to storage', async () => {
    const { result } = await setup();
    await act(() => result.current.toggleStoreSubscription('Zara'));
    await waitForSave();
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) as string);
    expect(saved.subscribedStores).toEqual(['AmericanEagle', 'Zara']);
  });
});

describe('UserContext with more than one account', () => {
  type Props = { userId: string | null };

  // One phone: the same provider stays mounted while accounts sign in and out.
  const setupAccounts = async (first: string | null) => {
    let userId = first;
    const hook = await renderHook(() => useUser(), {
      wrapper: ({ children }) => <UserProvider userId={userId}>{children}</UserProvider>,
    });
    await act(async () => {});
    const switchTo = async (next: Props['userId']) => {
      userId = next;
      await hook.rerender({});
      await act(async () => {});
    };
    return { ...hook, switchTo };
  };

  const stored = async (key: string) => {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  };

  const shared = {
    subscribedStores: ['Nike'],
    favorites: [makeProduct(1)],
    lists: [{ id: 'l1', name: 'Old list', products: [], createdAt: '2026-01-01T00:00:00.000Z' }],
    favoritesNewestFirst: true,
  };

  it('keeps each account to its own data, and gives it back on the next sign-in', async () => {
    const { result, switchTo } = await setupAccounts('account-a');
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await act(() => result.current.toggleStoreSubscription('Zara'));
    await act(() => result.current.createList('A list'));
    await act(() => result.current.followUser('friend'));

    await switchTo(null);
    expect(result.current.favorites).toEqual([]);

    await switchTo('account-b');
    expect(result.current.favorites).toEqual([]);
    expect(result.current.lists).toEqual([]);
    expect(result.current.subscribedStores).toEqual(['AmericanEagle']);
    expect(result.current.isFollowing('friend')).toBe(false);
    await act(() => result.current.toggleFavorite(makeProduct(2)));

    await switchTo(null);
    await switchTo('account-a');
    expect(result.current.favorites).toEqual([makeProduct(1)]);
    expect(result.current.lists.map((l) => l.name)).toEqual(['A list']);
    expect(result.current.subscribedStores).toEqual(['AmericanEagle', 'Zara']);
    expect((await stored(keyFor('account-b'))).favorites).toEqual([makeProduct(2)]);
  });

  it('never shows the previous account while the next one loads', async () => {
    const seen: { userId: string | null; favorites: number }[] = [];
    let userId: string | null = 'account-a';
    const hook = await renderHook(
      () => {
        const user = useUser();
        seen.push({ userId, favorites: user.favorites.length });
        return user;
      },
      { wrapper: ({ children }) => <UserProvider userId={userId}>{children}</UserProvider> }
    );
    await act(async () => {});
    await act(() => hook.result.current.toggleFavorite(makeProduct(1)));

    userId = 'account-b';
    await hook.rerender({});
    await act(async () => {});
    expect(seen.filter((r) => r.userId === 'account-b').every((r) => r.favorites === 0)).toBe(true);
  });

  it('moves the data from before the update to the first account that signs in', async () => {
    await AsyncStorage.setItem(SHARED_KEY, JSON.stringify(shared));

    // Signed out: nobody claims the data yet.
    const { result, switchTo } = await setupAccounts(null);
    expect(result.current.favorites).toEqual([]);
    expect(await stored(SHARED_KEY)).toEqual(shared);

    await switchTo('account-a');
    expect(result.current.favorites).toEqual(shared.favorites);
    expect(result.current.lists).toEqual(shared.lists);
    expect(result.current.subscribedStores).toEqual(['Nike']);
    expect(await stored(SHARED_KEY)).toBeNull();
    expect(await stored(keyFor('account-a'))).toEqual(shared);

    await switchTo('account-b');
    expect(result.current.favorites).toEqual([]);
    expect(result.current.subscribedStores).toEqual(['AmericanEagle']);
  });

  it('gives the shared data to one account even when removing it fails', async () => {
    await AsyncStorage.setItem(SHARED_KEY, JSON.stringify(shared));
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    (AsyncStorage.removeItem as jest.Mock).mockRejectedValueOnce(new Error('storage unavailable'));

    const { result, switchTo } = await setupAccounts('account-a');
    expect(await stored(SHARED_KEY)).toEqual(shared);
    expect(result.current.favorites).toEqual(shared.favorites);

    await switchTo('account-b');
    expect(result.current.favorites).toEqual([]);
    await waitForSave();
    expect(await stored(keyFor('account-b'))).toMatchObject({ favorites: [] });

    await switchTo('account-a');
    expect(result.current.favorites).toEqual(shared.favorites);
    error.mockRestore();
  });

  it('does not bring back data when a reset lands while it is being moved', async () => {
    await AsyncStorage.setItem(SHARED_KEY, JSON.stringify(shared));
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const getItem = AsyncStorage.getItem as jest.Mock;
    const original = getItem.getMockImplementation()!;
    getItem.mockImplementation(async (key: string) => {
      const value = await original(key);
      if (key === SHARED_KEY) await gate;
      return value;
    });

    const { result } = await setupAccounts('account-a');
    await act(() => result.current.resetUserData());
    await act(async () => release());
    await act(async () => {});
    getItem.mockImplementation(original);

    expect(result.current.favorites).toEqual([]);
    expect(await stored(SHARED_KEY)).toBeNull();
    expect((await stored(keyFor('account-a'))).favorites).toEqual([]);
  });

  it('clears only the signed-in account on reset', async () => {
    await AsyncStorage.setItem(keyFor('account-b'), JSON.stringify(shared));
    const { result, switchTo } = await setupAccounts('account-a');
    await act(() => result.current.toggleFavorite(makeProduct(2)));

    await act(() => result.current.resetUserData());
    await act(async () => {});
    expect(result.current.favorites).toEqual([]);
    expect((await stored(keyFor('account-a'))).favorites).toEqual([]);

    // Changes made after the reset are still saved.
    await act(() => result.current.toggleFavorite(makeProduct(3)));
    await waitForSave();
    expect((await stored(keyFor('account-a'))).favorites).toEqual([makeProduct(3)]);

    await switchTo('account-b');
    expect(result.current.favorites).toEqual(shared.favorites);
  });

  it('does not overwrite saved data that could not be read', async () => {
    await AsyncStorage.setItem(keyFor('account-a'), JSON.stringify(shared));
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('storage unavailable'));

    const { result } = await setupAccounts('account-a');
    expect(result.current.accountDataStatus).toBe('error');
    await act(() => result.current.toggleStoreSubscription('Zara'));
    await act(async () => {});
    expect(await stored(keyFor('account-a'))).toEqual(shared);

    await act(() => result.current.retryAccountData());
    await act(async () => {});
    expect(result.current.accountDataStatus).toBe('ready');
    expect(result.current.subscribedStores).toEqual(['Nike']);
    error.mockRestore();
  });
});

describe('UserContext delayed save', () => {
  const setItem = AsyncStorage.setItem as jest.Mock;
  const writes = () => setItem.mock.calls.filter(([key]) => key === keyFor('account-a'));
  const savedLinks = async (userId = 'account-a') => {
    const raw = (await AsyncStorage.getItem(keyFor(userId))) as string;
    return JSON.parse(raw).favorites.map((p: { item_link: string }) => p.item_link);
  };

  let appStateListeners: ((state: AppStateStatus) => void)[] = [];
  const moveTo = (state: AppStateStatus) => act(() => appStateListeners.forEach((l) => l(state)));

  beforeEach(() => {
    appStateListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      appStateListeners.push(listener);
      return { remove: () => void (appStateListeners = appStateListeners.filter((l) => l !== listener)) };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const setupAccount = async () => {
    let userId: string | null = 'account-a';
    const hook = await renderHook(() => useUser(), {
      wrapper: ({ children }) => <UserProvider userId={userId}>{children}</UserProvider>,
    });
    await waitForSave();
    setItem.mockClear();
    const switchTo = async (next: string | null) => {
      userId = next;
      await hook.rerender({});
      await act(async () => {});
    };
    return { ...hook, switchTo };
  };

  it('writes once for quick taps, with the last change', async () => {
    const { result } = await setupAccount();
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await act(() => result.current.toggleFavorite(makeProduct(2)));
    await act(() => result.current.toggleFavorite(makeProduct(3)));
    await act(() => result.current.toggleFavorite(makeProduct(2)));
    expect(writes()).toHaveLength(0);

    await waitForSave();
    expect(writes()).toHaveLength(1);
    expect(await savedLinks()).toEqual([makeProduct(3).item_link, makeProduct(1).item_link]);
  });

  it.each(['background', 'inactive'] as const)('writes at once when the app goes %s', async (state) => {
    const { result } = await setupAccount();
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await moveTo(state);
    expect(await savedLinks()).toEqual([makeProduct(1).item_link]);

    await waitForSave();
    expect(writes()).toHaveLength(1);
  });

  it('writes the last change when the account changes, and gives it back', async () => {
    const { result, switchTo } = await setupAccount();
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await switchTo('account-b');
    expect(await savedLinks()).toEqual([makeProduct(1).item_link]);
    expect(result.current.favorites).toEqual([]);

    await switchTo('account-a');
    expect(result.current.favorites).toEqual([makeProduct(1)]);
  });

  it('writes the last change when the provider is removed', async () => {
    const { result, unmount } = await setupAccount();
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await unmount();
    expect(await savedLinks()).toEqual([makeProduct(1).item_link]);
  });

  it('writes a reset at once', async () => {
    const { result } = await setupAccount();
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await act(() => result.current.resetUserData());
    expect(await savedLinks()).toEqual([]);
  });

  it('keeps the functions the same until the account changes', async () => {
    const { result, switchTo } = await setupAccount();
    const { toggleFavorite, toggleStoreSubscription } = result.current;
    await act(() => toggleFavorite(makeProduct(1)));
    expect(result.current.toggleFavorite).toBe(toggleFavorite);
    expect(result.current.toggleStoreSubscription).toBe(toggleStoreSubscription);

    await switchTo('account-b');
    expect(result.current.toggleFavorite).not.toBe(toggleFavorite);
  });
});

describe('UserContext with damaged saved items', () => {
  const copyKey = `${KEY}:unreadable`;
  const broken = '{"favorites":[';

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('copies broken text aside before it writes over it', async () => {
    await AsyncStorage.setItem(KEY, broken);
    const { result } = await setup();
    await waitForSave();
    expect(result.current.accountDataStatus).toBe('ready');
    expect(result.current.favorites).toEqual([]);
    expect(await AsyncStorage.getItem(copyKey)).toBe(broken);
  });

  it('loads the good products and lists beside damaged ones', async () => {
    const raw = JSON.stringify({
      subscribedStores: ['Nike', 7],
      favorites: [makeProduct(1), { item_link: 'no-name' }, null, makeProduct(2)],
      lists: [
        { id: 'l1', name: 'Good', createdAt: '2026-01-01', products: [makeProduct(3), 'x'] },
        { id: 'l2', name: 'No products', createdAt: '2026-01-02' },
        { name: 'No id', products: [] },
      ],
      favoritesNewestFirst: true,
    });
    await AsyncStorage.setItem(KEY, raw);
    const { result } = await setup();

    expect(result.current.subscribedStores).toEqual(['Nike']);
    expect(result.current.favorites).toEqual([makeProduct(1), makeProduct(2)]);
    expect(result.current.lists.map((l) => [l.id, l.products])).toEqual([
      ['l1', [makeProduct(3)]],
      ['l2', []],
    ]);
    expect(await AsyncStorage.getItem(copyKey)).toBe(raw);
  });

  it.each(['null', '[]', '"text"', '{"favorites":{}}'])('keeps a copy of %s', async (raw) => {
    await AsyncStorage.setItem(KEY, raw);
    await setup();
    expect(await AsyncStorage.getItem(copyKey)).toBe(raw);
  });

  it('never replaces an older copy, and does not copy the same text twice', async () => {
    await AsyncStorage.setItem(copyKey, 'older');
    await AsyncStorage.setItem(KEY, broken);
    const first = await setup();
    await first.unmount();
    await AsyncStorage.setItem(KEY, broken);
    await setup();

    expect(await AsyncStorage.getItem(copyKey)).toBe('older');
    expect(await AsyncStorage.getItem(`${copyKey}:2`)).toBe(broken);
    expect(await AsyncStorage.getItem(`${copyKey}:3`)).toBeNull();
  });

  it('writes nothing when the copy fails', async () => {
    await AsyncStorage.setItem(KEY, broken);
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    const { result } = await setup();
    await act(() => result.current.toggleFavorite(makeProduct(1)));
    await waitForSave();

    expect(result.current.accountDataStatus).toBe('error');
    expect(await AsyncStorage.getItem(KEY)).toBe(broken);
    expect(await AsyncStorage.getItem(copyKey)).toBeNull();
  });

  it('deletes the copies with the account, and only that account\'s', async () => {
    const other = `${keyFor('other')}:unreadable`;
    await AsyncStorage.setItem(other, 'theirs');
    await AsyncStorage.setItem(`${copyKey}:2`, 'mine');
    await AsyncStorage.setItem(KEY, broken);
    const { result } = await setup();

    await act(() => result.current.resetUserData());
    await act(async () => {});

    expect(await AsyncStorage.getItem(copyKey)).toBeNull();
    expect(await AsyncStorage.getItem(`${copyKey}:2`)).toBeNull();
    expect(await AsyncStorage.getItem(other)).toBe('theirs');
  });
});
