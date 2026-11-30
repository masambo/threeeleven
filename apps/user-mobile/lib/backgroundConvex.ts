/**
 * Convex access for code that runs outside React — background location and
 * geofencing tasks, which can fire while the app is closed. Each call gets a
 * fresh Clerk session token (Clerk restores the session from secure storage).
 */
import { getClerkInstance } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { ConvexHttpClient } from 'convex/browser';

const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL ?? 'http://127.0.0.1:3210';
const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

let client: ConvexHttpClient | null = null;

async function getConvexToken(): Promise<string | null> {
  if (!publishableKey) {
    return null;
  }
  const clerk = getClerkInstance({ publishableKey, tokenCache });
  if (!clerk.loaded) {
    await clerk.load();
  }
  const session = clerk.session;
  if (!session) {
    return null;
  }
  try {
    return await session.getToken({ template: 'convex' });
  } catch {
    // Instances using Clerk's native Convex integration have no template.
    return await session.getToken();
  }
}

/** An authenticated HTTP client, or null when nobody is signed in. */
export async function getBackgroundConvex(): Promise<ConvexHttpClient | null> {
  const token = await getConvexToken();
  if (!token) {
    return null;
  }
  client ??= new ConvexHttpClient(convexUrl);
  client.setAuth(token);
  return client;
}
