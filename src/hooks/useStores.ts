import { useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import { reportError } from '../lib/errorReporting';

/** The store list, shared by every caller so the app asks for it once per session. */
type StoreList = {
  /** `null` until a load succeeds. */
  names: string[] | null;
  fetching: boolean;
  error: string | null;
};

const NOT_LOADED: StoreList = { names: null, fetching: false, error: null };
const NO_STORES: string[] = [];

let list = NOT_LOADED;
let request: Promise<void> | null = null;
/** Bumped by a reset so a request from before it is dropped. */
let generation = 0;
const listeners = new Set<() => void>();

const getList = () => list;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const publish = (next: StoreList) => {
  list = next;
  listeners.forEach(listener => listener());
};

async function fetchStores(mine: number) {
  try {
    const { data, error } = await supabase.from('stores').select('name,domain');
    if (error) throw error;
    const names = (data ?? [])
      .map(row => row.name)
      .filter((name): name is string => typeof name === 'string' && name.trim() !== '');
    if (mine === generation) publish({ names, fetching: false, error: null });
  } catch (e) {
    reportError('Error loading stores', e);
    // A failed reload keeps the list the screens already show.
    if (mine === generation) {
      publish({ names: list.names, fetching: false, error: list.names ? null : 'Could not load stores.' });
    }
  }
}

/** Loads the list, or joins the load already on its way. */
function loadStores(): Promise<void> {
  if (request) return request;
  publish({ ...list, fetching: true, error: null });
  const started = fetchStores(generation).finally(() => {
    if (request === started) request = null;
  });
  request = started;
  return started;
}

/** Forgets the list, so that each test starts as a new session. */
export function resetStoreList() {
  generation++;
  request = null;
  publish(NOT_LOADED);
}

/**
 * The raw names of every supported store from the stores table. `enabled: false` loads nothing.
 * `refetch` asks again; the list already loaded stays until the new one arrives.
 */
export const useStores = (enabled = true) => {
  const { names, fetching, error } = useSyncExternalStore(subscribe, getList);
  // A caller that appears after a failed load tries again, and must not take the old error as its answer.
  const [retrying, setRetrying] = useState(() => enabled && getList().error !== null);

  useEffect(() => {
    if (!enabled) return;
    if (getList().names === null) void loadStores();
    setRetrying(false);
  }, [enabled]);

  const loading = enabled && (retrying || (names === null && (fetching || error === null)));

  return { stores: names ?? NO_STORES, loading, error: retrying ? null : error, refetch: loadStores };
};
