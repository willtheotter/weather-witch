// Optional accounts through Clerk, shared with the other studio apps.
// Without VITE_CLERK_PUBLISHABLE_KEY the app runs signed-out, and saved
// places stay on this device.
import { createContext, useContext, useMemo } from 'react';
import { ClerkProvider, SignInButton, SignedIn, SignedOut, UserButton, useAuth } from '@clerk/clerk-react';
import { CLERK_KEY } from '../config.js';

const SIGNED_OUT = { enabled: false, signedIn: false, userId: null, getToken: async () => null };
const AccountContext = createContext(SIGNED_OUT);

export function AuthProvider({ children }) {
  if (!CLERK_KEY) return <AccountContext.Provider value={SIGNED_OUT}>{children}</AccountContext.Provider>;
  return (
    <ClerkProvider publishableKey={CLERK_KEY}>
      <ClerkBridge>{children}</ClerkBridge>
    </ClerkProvider>
  );
}

function ClerkBridge({ children }) {
  const { isSignedIn, userId, getToken } = useAuth();
  const value = useMemo(
    () => ({ enabled: true, signedIn: Boolean(isSignedIn), userId: userId ?? null, getToken }),
    [isSignedIn, userId, getToken]
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export const useAccount = () => useContext(AccountContext);

export function AccountButton() {
  const { enabled } = useAccount();
  if (!enabled) return null;
  return (
    <>
      <SignedOut>
        <SignInButton mode="modal">
          <button type="button" className="link-button">
            Sign in
          </button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <UserButton />
      </SignedIn>
    </>
  );
}
