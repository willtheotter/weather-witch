// The Clerk half of accounts. Loaded only when VITE_CLERK_PUBLISHABLE_KEY is
// set, so the app without accounts never downloads Clerk.
import { useMemo } from 'react';
import { ClerkProvider, SignInButton, SignedIn, SignedOut, UserButton, useAuth } from '@clerk/clerk-react';
import { AccountContext } from './AuthProvider.jsx';

export default function ClerkAuth({ publishableKey, children }) {
  return (
    <ClerkProvider publishableKey={publishableKey}>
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

export function AccountButton() {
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
