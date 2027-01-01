import { createContext } from 'react';

/** Closes the sign-in screens to go back to browsing. `null` where there is nothing to go back to. */
export const CloseAccountScreen = createContext<(() => void) | null>(null);
