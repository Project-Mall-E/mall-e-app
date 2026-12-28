import { SavedSize } from '../types';

const NONE: SavedSize[] = [];

/** The sizes in the user's shopping profile. The profile cannot hold sizes yet, so there are none. */
export function useSavedSizes(): SavedSize[] {
  return NONE;
}
