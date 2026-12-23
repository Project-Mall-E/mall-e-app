import React, { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { markBadgeSeen, markLabelsSeen, resetNewStores, useNewStores } from './useNewStores';
import { seenStoresKey } from '../lib/seenStoresKey';
import { UserProvider } from '../context/UserContext';

const mockUseStores = jest.fn();
jest.mock('./useStores', () => ({ useStores: () => mockUseStores() }));

/** The same array for the same list, as the real hook gives. */
const load = (stores: string[]) => mockUseStores.mockReturnValue({ stores });

const saved = async (userId = 'a') => JSON.parse((await AsyncStorage.getItem(seenStoresKey(userId))) ?? 'null');

async function start(userId = 'a') {
  let account = userId;
  const wrapper = ({ children }: { children: ReactNode }) => <UserProvider userId={account}>{children}</UserProvider>;
  const hook = await renderHook(() => useNewStores(), { wrapper });
  await act(async () => {});
  return {
    ...hook,
    signIn: async (next: string) => {
      account = next;
      await hook.rerender(undefined);
      await act(async () => {});
    },
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUseStores.mockReset();
});

afterEach(() => jest.restoreAllMocks());

/** An app restart: the memory is gone, the phone's storage is not. */
const restart = async () => {
  await act(async () => resetNewStores());
};

describe('useNewStores', () => {
  it('records the stores as seen on the first load and shows nothing', async () => {
    load(['Nike', 'Zara']);
    const { result } = await start();
    expect(result.current.hasNewStores).toBe(false);
    expect(result.current.newStoreNames.size).toBe(0);
    expect(await saved()).toEqual({ badge: ['Nike', 'Zara'], label: ['Nike', 'Zara'] });
  });

  it('clears the badge and the label at different times, and both stay cleared after a restart', async () => {
    load(['Nike']);
    await (await start()).unmount();
    await restart();
    load(['Nike', 'Zara']);
    const second = await start();
    expect(second.result.current.hasNewStores).toBe(true);
    expect([...second.result.current.newStoreNames]).toEqual(['Zara']);

    await act(async () => markBadgeSeen());
    expect(second.result.current.hasNewStores).toBe(false);
    expect([...second.result.current.newStoreNames]).toEqual(['Zara']);

    await act(async () => markLabelsSeen());
    expect(second.result.current.newStoreNames.size).toBe(0);
    await second.unmount();
    await restart();
    const third = await start();
    expect(third.result.current.hasNewStores).toBe(false);
    expect(third.result.current.newStoreNames.size).toBe(0);

    await third.unmount();
    await restart();
    load(['Nike', 'Zara', 'Puma']);
    const fourth = await start();
    expect(fourth.result.current.hasNewStores).toBe(true);
    expect([...fourth.result.current.newStoreNames]).toEqual(['Puma']);
  });

  it('gives a store that left and came back no badge', async () => {
    await AsyncStorage.setItem(seenStoresKey('a'), JSON.stringify({ badge: ['Nike', 'Zara'], label: ['Nike', 'Zara'] }));
    load(['Nike']);
    const first = await start();
    expect(first.result.current.hasNewStores).toBe(false);
    await first.unmount();
    await restart();
    load(['Nike', 'Zara']);
    expect((await start()).result.current.hasNewStores).toBe(false);
  });

  it('leaves the record alone after a failed or empty load', async () => {
    const record = { badge: ['Nike'], label: ['Nike'] };
    await AsyncStorage.setItem(seenStoresKey('a'), JSON.stringify(record));
    load([]);
    const { result } = await start();
    await act(async () => {
      markBadgeSeen();
      markLabelsSeen();
    });
    expect(result.current.hasNewStores).toBe(false);
    expect(await saved()).toEqual(record);
    expect(await saved('b')).toBeNull();
  });

  it('keeps a record for each account', async () => {
    await AsyncStorage.setItem(seenStoresKey('a'), JSON.stringify({ badge: ['Nike'], label: ['Nike'] }));
    load(['Nike', 'Zara']);
    const hook = await start('a');
    expect(hook.result.current.hasNewStores).toBe(true);
    await hook.signIn('b');
    expect(hook.result.current.hasNewStores).toBe(false);
    expect(await saved('b')).toEqual({ badge: ['Nike', 'Zara'], label: ['Nike', 'Zara'] });
    await hook.signIn('a');
    await waitFor(() => expect(hook.result.current.hasNewStores).toBe(true));
    expect(await saved('a')).toEqual({ badge: ['Nike'], label: ['Nike'] });
  });

  it('shows no badge and writes nothing when the record cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    // The storage stand-in is already a mock, so a lasting answer would reach later tests.
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    const write = jest.spyOn(AsyncStorage, 'setItem');
    write.mockClear();
    load(['Nike']);
    const { result } = await start();
    expect(result.current.hasNewStores).toBe(false);
    expect(write).not.toHaveBeenCalledWith(seenStoresKey('a'), expect.anything());
  });

  it('starts again from the current stores when the record is broken', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await AsyncStorage.setItem(seenStoresKey('a'), '{not json');
    load(['Nike']);
    const { result } = await start();
    expect(result.current.hasNewStores).toBe(false);
    expect(await saved()).toEqual({ badge: ['Nike'], label: ['Nike'] });
  });
});
