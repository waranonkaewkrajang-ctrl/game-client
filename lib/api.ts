import axios from 'axios';
import { hasSignedInMarker, markSignedIn, markSignedOut } from './session-marker';

const SIGN_IN_ENDPOINTS = ['/auth/login', '/auth/verify-2fa', '/auth/logout'];

const api = axios.create({
  baseURL: 'https://admintg289.sbs/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('user_token');
    // a caller that sends a token explicitly (logout, see revokeToken) keeps it
    if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    // the stored token just worked: if the marker cookie went missing, put it back so proxy.ts does not
    // bounce this signed-in page through /login on the next members-only page.
    // Only for the token that is stored NOW: a reply to a request sent before logout / a 401 must not
    // re-create the marker after it was cleared.
    if (typeof window !== 'undefined' && !hasSignedInMarker()) {
      const current = localStorage.getItem('user_token');
      if (current && String(res.config?.headers?.Authorization ?? '') === `Bearer ${current}`) markSignedIn();
    }
    return res;
  },
  (err) => {
    // 401 from the sign-in endpoints means "wrong / expired code", not "session ended": let the page show
    // the message (the backend answers a wrong 2FA code with 401). Logout handles its own navigation.
    const signInCall = SIGN_IN_ENDPOINTS.includes(String(err.config?.url ?? ''));
    if (err.response?.status === 401 && typeof window !== 'undefined' && !signInCall) {
      // Log out only when the rejected request used the token that is stored now. A 401 for an older token
      // (another tab/page still holding a revoked one, or a request sent before a fresh login) must not
      // wipe the new login — that bounced customers from /lobby straight back to /login.
      const current = localStorage.getItem('user_token');
      const sent = String(err.config?.headers?.Authorization ?? '');
      if (!current || sent === `Bearer ${current}`) {
        localStorage.removeItem('user_token');
        localStorage.removeItem('user_data');
        markSignedOut();
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

/**
 * Ask the backend to revoke this login (it deletes the token that is sent). The token is passed in and sent
 * explicitly because callers clear localStorage straight after — the request interceptor would run too late
 * and send no token, so the backend answered 401 and the token stayed valid. Never throws; resolves within ~3 s.
 */
export async function revokeToken(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` }, timeout: 3000 });
  } catch {
    /* offline / already expired: the local logout still goes ahead */
  }
}

export default api;