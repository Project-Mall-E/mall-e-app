// What a signed-out user asked for that needs an account, and what they closed. All of it lives in
// memory only: nothing is kept on the phone for a signed-out user.
import React, { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Product } from '../types';

export type AccountAction =
  | { kind: 'favorite'; product: Product }
  | { kind: 'follow'; store: string }
  /** Without a product there is nothing to add: the user asked about lists. */
  | { kind: 'lists'; product?: Product }
  | { kind: 'shoppingProfile' }
  /** An invitation to sign up, with nothing to finish afterwards. */
  | { kind: 'join' };

/** The invitations that can be closed until the app starts again. */
export type Invitation = 'home' | 'sizes';

type AccountRequest = {
  /** Shown in the sign-in request, or `null` while there is none. */
  asked: AccountAction | null;
  /** The action to finish once the user is signed in. */
  pending: AccountAction | null;
  /** The product whose "Add to List" sheet must open after sign-in. */
  listSheetFor: string | null;
  ask: (action: AccountAction) => void;
  /** Closes the request and forgets the action. */
  dismiss: () => void;
  /** The user went on to sign in or sign up. */
  accept: () => void;
  setPending: (action: AccountAction | null) => void;
  setListSheetFor: (link: string | null) => void;
  closed: ReadonlySet<Invitation>;
  closeInvitation: (invitation: Invitation) => void;
};

const AccountRequestContext = createContext<AccountRequest | undefined>(undefined);

export function AccountRequestProvider({ children }: { children: ReactNode }) {
  const [asked, setAsked] = useState<AccountAction | null>(null);
  const [pending, setPending] = useState<AccountAction | null>(null);
  const [listSheetFor, setListSheetFor] = useState<string | null>(null);
  const [closed, setClosed] = useState<ReadonlySet<Invitation>>(new Set());

  const dismiss = useCallback(() => setAsked(null), []);
  const accept = useCallback(() => {
    setPending(asked);
    setAsked(null);
  }, [asked]);
  const closeInvitation = useCallback(
    (invitation: Invitation) => setClosed((before) => new Set(before).add(invitation)),
    []
  );

  const value = useMemo(
    () => ({
      asked,
      pending,
      listSheetFor,
      ask: setAsked,
      dismiss,
      accept,
      setPending,
      setListSheetFor,
      closed,
      closeInvitation,
    }),
    [asked, pending, listSheetFor, dismiss, accept, closed, closeInvitation]
  );

  return <AccountRequestContext.Provider value={value}>{children}</AccountRequestContext.Provider>;
}

export function useAccountRequest() {
  const context = useContext(AccountRequestContext);
  if (!context) {
    throw new Error('useAccountRequest must be used within AccountRequestProvider');
  }
  return context;
}
