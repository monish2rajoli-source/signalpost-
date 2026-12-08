import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  formatFirebaseAuthError as formatFirebaseAuthErrorCore,
  type FormattedAuthError,
} from './authErrors';

export type { FormattedAuthError };

export const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);

let isSigningIn = false;
// Strictly in-memory OAuth access token cache — NEVER written to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

export function formatFirebaseAuthError(
  error: unknown,
  currentHostname: string = typeof window !== 'undefined' ? window.location.hostname : ''
): FormattedAuthError {
  return formatFirebaseAuthErrorCore(error, firebaseConfig.projectId, currentHostname);
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (
  forceConsent: boolean = false
): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const signInProvider = new GoogleAuthProvider();
    for (const scope of SCOPES) {
      signInProvider.addScope(scope);
    }
    signInProvider.setCustomParameters({
      prompt: forceConsent ? 'consent select_account' : 'select_account',
    });
    const result = await signInWithPopup(auth, signInProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Gmail read-only access token from Google sign-in.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
