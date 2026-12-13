import { isPublicContent } from "./public-pages";

// Floating "สูตรบาคาร่า" widget (Script Tag Embed). The button loads /w.js and opens /embed from this origin,
// so both must stay reachable there. The site domains must be listed in that service's "เว็บไซต์ที่อนุญาตให้ติดตั้ง".
// Reviewed 2026-12-14: w.js only uses its own localStorage keys (apmw-*), never reads our token/cookies, and shows the
// panel in a sandboxed cross-origin iframe.
export const FORMULA_WIDGET_ORIGIN = "https://admin-formula.duckdns.org";
export const FORMULA_WIDGET_SRC = `${FORMULA_WIDGET_ORIGIN}/w.js`;

/**
 * Owner's rule (2026-12-14): the button is for signed-in members only — never on the landing-template pages
 * (isPublicContent: /, /guide/*, /football/*) nor on /login and /register, even for a signed-in visitor.
 */
export function showFormulaWidget(pathname: string, signedIn: boolean): boolean {
  return signedIn && !isPublicContent(pathname) && pathname !== "/login" && pathname !== "/register";
}
