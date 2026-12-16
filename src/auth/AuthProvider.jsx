// Optional accounts through Clerk, shared with the other studio apps.
// Without VITE_CLERK_PUBLISHABLE_KEY the app runs signed-out, saved places
// stay on this device, and Clerk's code is never downloaded.
import { Suspense, createContext, lazy, useContext } from 'react';
import { CLERK_KEY } from '../config.js';

const SIGNED_OUT = { enabled: false, signedIn: false, userId: null, getToken: async () => null };
export const AccountContext = createContext(SIGNED_OUT);

const ClerkAuth = CLERK_KEY ? lazy(() => import('./ClerkAuth.jsx')) : null;
const ClerkAccountButton = CLERK_KEY ? lazy(() => import('./ClerkAuth.jsx').then((m) => ({ default: m.AccountButton }))) : null;

export function AuthProvider({ children }) {
  if (!ClerkAuth) return <AccountContext.Provider value={SIGNED_OUT}>{children}</AccountContext.Provider>;
  // With accounts on, the app waits for Clerk so it mounts once, signed in or out.
  return (
    <Suspense fallback={null}>
      <ClerkAuth publishableKey={CLERK_KEY}>{children}</ClerkAuth>
    </Suspense>
  );
}

export const useAccount = () => useContext(AccountContext);

export function AccountButton() {
  if (!ClerkAccountButton) return null;
  return (
    <Suspense fallback={null}>
      <ClerkAccountButton />
    </Suspense>
  );
}
