// Who is signed in, and their profile, settings and preferences.
//
// A React "context" shares a value with every screen below it, without passing
// it down by hand: a bit like a PL/SQL package variable for the session.
// Screens read it with useAccount(); when it changes, they redraw.

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as api from '../api';
import type { Account } from '../api';
import { cacheAccount, clearCachedAccount, loadCachedAccount } from '../storage/accountStorage';
import { clearCooking } from '../storage/cookingStorage';
import { clearCachedPlan } from '../storage/planStorage';
import { clearTimers } from './timerAlarms';

export type AccountState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; account: Account };

interface AccountContextValue {
  state: AccountState;
  /** The signed-in user's id; null when nobody is (or we don't know yet). */
  userId: string | null;
  /** Stores the newer account that a save returned. */
  setAccount: (account: Account) => void;
  /** Loads the account again, e.g. after a failed start. */
  reload: () => void;
  signOut: () => Promise<void>;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  // undefined = we don't know yet whether someone is signed in
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [state, setState] = useState<AccountState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => api.onUserChange(setUserId), []);

  // Runs again whenever the user changes, or reload() bumps `attempt`
  useEffect(() => {
    if (userId === undefined) return;
    if (userId === null) {
      setState({ status: 'signedOut' });
      return;
    }
    // If the user changes while a load is under way, ignore the old answer
    let current = true;
    setState({ status: 'loading' });
    (async () => {
      try {
        const account = await api.getAccount();
        if (current) setState({ status: 'ready', account });
        await cacheAccount(userId, account);
      } catch (error) {
        const cached = await loadCachedAccount(userId).catch(() => null);
        if (!current) return;
        if (cached) setState({ status: 'ready', account: cached });
        else setState({ status: 'failed', message: messageFrom(error) });
      }
    })().catch(() => undefined); // a failed cache write is harmless
    return () => {
      current = false;
    };
  }, [userId, attempt]);

  // useCallback and useMemo keep the same function/object between draws, so
  // screens only redraw when the account really changes.
  const setAccount = useCallback(
    (account: Account) => {
      setState({ status: 'ready', account });
      if (userId) cacheAccount(userId, account).catch(() => undefined);
    },
    [userId],
  );
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const signOut = useCallback(async () => {
    await Promise.all([clearCachedAccount(), clearCachedPlan(), clearCooking(), clearTimers()]).catch(() => undefined);
    await api.signOut();
  }, []);

  const value = useMemo(
    () => ({ state, userId: userId ?? null, setAccount, reload, signOut }),
    [state, userId, setAccount, reload, signOut],
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccountState(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccountState needs an AccountProvider above it');
  return value;
}

/** For screens that only show once the account has loaded. */
export function useAccount(): { userId: string; account: Account; setAccount: (account: Account) => void } {
  const { state, userId, setAccount } = useAccountState();
  if (state.status !== 'ready' || userId === null) throw new Error('useAccount was used before the account loaded');
  return { userId, account: state.account, setAccount };
}

/** The message to show for any failed call. */
export function messageFrom(error: unknown): string {
  return error instanceof api.ApiError ? error.message : 'Something went wrong. Please try again.';
}
