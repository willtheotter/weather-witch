// Verifies Clerk session tokens from the shared studio Clerk instance.
import { verifyToken } from '@clerk/backend';
import { allowedOrigins, httpError } from './http.js';

export async function requireUser(request, env) {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw httpError(401, 'Sign in required');
  if (!env.CLERK_SECRET_KEY) throw httpError(501, 'Accounts are not configured');

  const parties = allowedOrigins(env).filter((o) => o !== '*');
  try {
    // Some @clerk/backend versions return the payload, newer ones { data, errors }.
    const result = await verifyToken(token, {
      secretKey: env.CLERK_SECRET_KEY,
      authorizedParties: parties.length ? parties : undefined,
    });
    if (result?.errors?.length) throw result.errors[0];
    const payload = result?.data ?? result;
    if (!payload?.sub) throw new Error('No subject in token');
    return payload.sub;
  } catch {
    throw httpError(401, 'Your session has expired. Sign in again.');
  }
}
