import { useEffect, useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUserSelector } from '../context/UserContext';
import { seenStoresKey } from '../lib/seenStoresKey';
import { useStores } from './useStores';
import { reportError } from '../lib/errorReporting';

/**
 * The store names an account has seen. The badges and the "New" labels clear at different
 * times, so each has its own list.
 */
type Seen = { badge: string[]; label: string[] };

type State = {
  userId: string | null;
  /** `null` until the account's record is read or made. */
  seen: Seen | null;
  /** The last store list that loaded. */
  stores: string[];
};

const NOTHING: State = { userId: null, seen: null, stores: [] };
let state = NOTHING;
/** The account whose record is being read. */
let reading: string | null = null;
const listeners = new Set<() => void>();

const getState = () => state;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const publish = (next: State) => {
  state = next;
  listeners.forEach(listener => listener());
};

function save(userId: string, seen: Seen) {
  AsyncStorage.setItem(seenStoresKey(userId), JSON.stringify(seen)).catch(error => {
    reportError('Error saving seen stores', error);
  });
}

/** `null` for no record, or one that cannot be used. */
function parse(raw: string | null): Seen | null {
  if (raw === null) return null;
  try {
    const saved = JSON.parse(raw) as Partial<Seen> | null;
    return Array.isArray(saved?.badge) && Array.isArray(saved?.label) ? (saved as Seen) : null;
  } catch (error) {
    reportError('Error parsing seen stores', error);
    return null;
  }
}

/** Takes a loaded store list, and reads the account's record if it is not in memory. */
async function open(userId: string, stores: string[]) {
  if (state.userId !== userId) publish({ userId, seen: null, stores });
  else if (state.stores !== stores) publish({ ...state, stores });
  if (state.seen !== null || reading === userId) return;
  reading = userId;
  try {
    let seen = parse(await AsyncStorage.getItem(seenStoresKey(userId)));
    // The account changed while the record was being read.
    if (state.userId !== userId) return;
    if (seen === null) {
      // First load for the account: every store that exists now counts as seen.
      seen = { badge: state.stores, label: state.stores };
      save(userId, seen);
    }
    publish({ ...state, seen });
  } catch (error) {
    // No record means no badge, and the saved one is left as it is.
    reportError('Error loading seen stores', error);
  } finally {
    if (reading === userId) reading = null;
  }
}

/** The loaded stores that are not in `seen`. */
const unseen = (stores: string[], seen: string[]) => {
  const known = new Set(seen);
  return stores.filter(name => !known.has(name));
};

function markSeen(kind: keyof Seen) {
  const { userId, seen, stores } = state;
  if (userId === null || seen === null) return;
  const added = unseen(stores, seen[kind]);
  if (added.length === 0) return;
  const next = { ...seen, [kind]: [...seen[kind], ...added] };
  publish({ ...state, seen: next });
  save(userId, next);
}

/** Removes the badges until another new store appears. */
export const markBadgeSeen = () => markSeen('badge');
/** Removes the "New" labels of the stores loaded now. */
export const markLabelsSeen = () => markSeen('label');

/** Forgets the record in memory, so that each test starts as a new session. */
export function resetNewStores() {
  reading = null;
  publish(NOTHING);
}

/** Which stores the signed-in account has not seen yet. */
export function useNewStores() {
  const userId = useUserSelector(values => values.accountId);
  const { stores } = useStores();
  const current = useSyncExternalStore(subscribe, getState);

  useEffect(() => {
    // A failed or empty load changes nothing.
    if (userId !== null && stores.length > 0) void open(userId, stores);
  }, [userId, stores]);

  const seen = current.userId === userId ? current.seen : null;
  const hasNewStores = useMemo(
    () => seen !== null && unseen(current.stores, seen.badge).length > 0,
    [seen, current.stores]
  );
  const newStoreNames = useMemo(
    () => new Set(seen === null ? [] : unseen(current.stores, seen.label)),
    [seen, current.stores]
  );

  return { hasNewStores, newStoreNames };
}
