export interface FormattedAuthError {
  code: string;
  message: string;
  actionHint?: string;
  actionUrl?: string;
  actionUrlLabel?: string;
}

/**
 * Translates raw Firebase Auth error codes into clear, actionable guidance
 * for both hosted AI Studio URLs and locally downloaded PC/laptop instances.
 */
export function formatFirebaseAuthError(
  error: unknown,
  projectId: string,
  currentHostname: string = typeof window !== 'undefined' ? window.location.hostname : ''
): FormattedAuthError {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  const rawMessage = errObj?.message || '';

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    const host = currentHostname || 'this domain';
    return {
      code: 'auth/unauthorized-domain',
      message: `Google sign-in is blocked on "${host}" because this domain is not listed in Firebase Authorized Domains.`,
      actionHint: `To connect Gmail from ${host}, open Firebase Console → Authentication → Settings → Authorized domains for project "${projectId}" and add "${host}", or open SignalPost from its hosted AI Studio URL.`,
      actionUrl: `https://console.firebase.google.com/project/${projectId}/authentication/settings`,
      actionUrlLabel: 'Open Firebase Settings',
    };
  }

  if (code === 'auth/popup-blocked' || rawMessage.includes('auth/popup-blocked')) {
    return {
      code: 'auth/popup-blocked',
      message: 'Your browser blocked the Google sign-in popup window.',
      actionHint:
        'Allow popups for this site in your browser address bar (or open the app in a standalone tab) and click Sign in with Google again.',
    };
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    rawMessage.includes('auth/popup-closed-by-user')
  ) {
    return {
      code: 'auth/popup-closed-by-user',
      message: 'The Google sign-in window was closed before completing authorization.',
      actionHint:
        'If Google showed "Error 403: access_denied" (Testing mode / unverified app), add that Gmail address under Google Cloud Console → Google Auth Platform → Audience → Test users, or connect any Gmail directly via Read-Only IMAP.',
      actionUrl: `https://console.cloud.google.com/auth/audience?project=${projectId}`,
      actionUrlLabel: 'Add Test User in Google Cloud',
    };
  }

  if (code === 'auth/operation-not-allowed' || rawMessage.includes('auth/operation-not-allowed')) {
    return {
      code: 'auth/operation-not-allowed',
      message: 'Google Sign-In is currently disabled in Firebase Authentication.',
      actionHint: `Enable the Google sign-in provider in Firebase Console → Authentication → Sign-in method for project "${projectId}".`,
      actionUrl: `https://console.firebase.google.com/project/${projectId}/authentication/providers`,
      actionUrlLabel: 'Open Firebase Auth',
    };
  }

  if (code === 'auth/network-request-failed' || rawMessage.includes('auth/network-request-failed')) {
    return {
      code: 'auth/network-request-failed',
      message: 'Network error while contacting Google sign-in servers.',
      actionHint:
        'Check your internet connection or disable ad/tracker blockers for firebaseapp.com and googleapis.com, then retry.',
    };
  }

  return {
    code: code || 'auth/unknown',
    message: rawMessage || 'Could not complete Google sign-in.',
    actionHint: 'Try opening the app in a standalone Chrome or Edge tab and signing in again.',
  };
}
