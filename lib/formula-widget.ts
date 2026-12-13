// Floating "สูตรบาคาร่า" widget (Script Tag Embed). The button loads /w.js and opens /embed from this origin,
// so both must stay reachable there. The site domains must be listed in that service's "เว็บไซต์ที่อนุญาตให้ติดตั้ง".
// Reviewed 2026-12-14: w.js only uses its own localStorage keys (apmw-*), never reads our token/cookies, and shows the
// panel in a sandboxed cross-origin iframe.
export const FORMULA_WIDGET_ORIGIN = "https://admin-formula.duckdns.org";
export const FORMULA_WIDGET_SRC = `${FORMULA_WIDGET_ORIGIN}/w.js`;
/** pages that never show the button (owner's request 2026-12-14: not on the login page) */
export const FORMULA_WIDGET_HIDDEN_PATHS: ReadonlySet<string> = new Set(["/login"]);
