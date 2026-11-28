import axios from 'axios';
import { markSignedOut } from './session-marker';

const api = axios.create({
  baseURL: 'https://admintg289.sbs/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('user_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      // Log out only when the rejected request used the token that is stored now. A 401 for an older token
      // (another tab/page still holding a revoked one, or a request sent before a fresh login) must not
      // wipe the new login — that bounced customers from /lobby straight back to /login.
      const current = localStorage.getItem('user_token');
      const sent = String(err.config?.headers?.Authorization ?? '');
      if (!current || sent === `Bearer ${current}`) {
        localStorage.removeItem('user_token');
        markSignedOut();
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;