import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

/** Goes up each time an account leaves: sign-out, deletion, or another account taking its place. */
export function useSignOutCount(): number {
  const { user } = useAuth();
  const id = user?.id ?? null;
  const [seen, setSeen] = useState({ id, count: 0 });
  if (seen.id !== id) setSeen({ id, count: seen.id === null ? seen.count : seen.count + 1 });
  return seen.count;
}
