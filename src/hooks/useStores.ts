import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Loads the raw names of every supported store from the stores table. `enabled: false` loads nothing. */
export const useStores = (enabled = true) => {
  const [stores, setStores] = useState<string[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase.from('stores').select('name,domain');
      if (queryError) throw queryError;
      const names = ((data ?? []) as { name: string | null }[])
        .map((row) => row.name)
        .filter((name): name is string => typeof name === 'string' && name.trim() !== '');
      setStores(names);
    } catch (e) {
      console.error('Error loading stores:', e);
      setStores([]);
      setError('Could not load stores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) refetch();
  }, [enabled, refetch]);

  return { stores, loading, error, refetch };
};
