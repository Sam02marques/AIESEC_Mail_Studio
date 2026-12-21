import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  reauthenticateWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

const TOKEN_EXPIRY_SAFETY_BUFFER_MS = 60 * 1000; // 1 min buffer before assumed expiry
const DEFAULT_TOKEN_TTL_MS = 58 * 60 * 1000;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

function createGoogleProvider(loginHint?: string): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  const params: Record<string, string> = {};
  if (loginHint) {
    params.login_hint = loginHint;
  } else {
    params.prompt = 'select_account';
  }
  provider.setCustomParameters(params);
  return provider;
}

let isSigningIn = false;
// Strictly in-memory token cache (never persisted to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;

type TokenListener = (token: string | null) => void;
const tokenListeners = new Set<TokenListener>();

function setInMemoryToken(token: string | null, ttlMs = DEFAULT_TOKEN_TTL_MS) {
  cachedAccessToken = token;
  tokenExpiresAt = token ? Date.now() + Math.max(60_000, ttlMs) : 0;
  for (const listener of tokenListeners) {
    listener(cachedAccessToken);
  }
}

export function subscribeTokenChanges(listener: TokenListener): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

export function isTokenValidInMemory(
  bufferMs = TOKEN_EXPIRY_SAFETY_BUFFER_MS
): boolean {
  if (!cachedAccessToken) return false;
  if (tokenExpiresAt <= 0) return true;
  return Date.now() < tokenExpiresAt - bufferMs;
}

/**
 * Returns the current in-memory access token if still valid.
 * Never opens an unprompted popup window (GIS token model popups are blocked
 * by browsers unless triggered directly by a user click).
 */
export async function ensureFreshAccessToken(
  forceRefresh = false
): Promise<string | null> {
  if (!forceRefresh && isTokenValidInMemory()) {
    return cachedAccessToken;
  }

  setInMemoryToken(null);
  return null;
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken && isTokenValidInMemory(0)) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      // Do not trigger a background popup on reload; surface the user so the
      // UI shows a 1-click "Reconectar Gmail" button instead.
      setInMemoryToken(null);
      onAuthFailure?.(user);
    }
  });
};

export const googleSignIn = async (
  hintEmail?: string
): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const effectiveHint = hintEmail || auth.currentUser?.email || undefined;
    const provider = createGoogleProvider(effectiveHint);
    const result = auth.currentUser
      ? await reauthenticateWithPopup(auth.currentUser, provider)
      : await signInWithPopup(auth, provider);

    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter o token de acesso do Google.');
    }
    setInMemoryToken(credential.accessToken, DEFAULT_TOKEN_TTL_MS);
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = () => {
  setInMemoryToken(null);
};

export const logout = async () => {
  await auth.signOut();
  setInMemoryToken(null);
};
