/**
 * "Signed in" marker cookie for the server-side redirect in proxy.ts.
 * It only says that this browser has a login — the real token stays in localStorage
 * and every API call is still checked by the backend, so the cookie carries no secret.
 */
// Renamed from "sn_session": pages still open with the code from before 29 Nov 2026 delete "sn_session" on every
// 401 (even for a token that is no longer theirs), which bounced the signed-in page to /login. They cannot touch
// this name, so that old code is harmless until those pages are closed.
export const SESSION_COOKIE = "sn_auth";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days; a stale marker only skips the early redirect

export function markSignedIn() {
  if (typeof document === "undefined") return;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SESSION_COOKIE}=1; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
}

/** true when the marker cookie is present (proxy.ts lets members-only pages through) */
export function hasSignedInMarker() {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((c) => c.startsWith(`${SESSION_COOKIE}=`) && c.length > SESSION_COOKIE.length + 1);
}

export function markSignedOut() {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

/** where to go after login: the ?next= path from the redirect, only if it is a local path */
export function nextPathAfterLogin(fallback = "/lobby") {
  if (typeof window === "undefined") return fallback;
  const raw = new URLSearchParams(window.location.search).get("next");
  // only a path on this site: "/\evil.com", "//evil.com", "https://…" etc. resolve to another origin and are refused
  if (!raw || !raw.startsWith("/") || /[\\\u0000-\u001f]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname.startsWith("/login")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
