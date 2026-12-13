"use client";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { FORMULA_WIDGET_SRC, showFormulaWidget } from "@/lib/formula-widget";

/** w.js puts one <apm-widget> on <html> with inline `display:block !important`, so a stylesheet cannot hide it —
 *  the inline value itself is switched. */
function setWidgetShown(shown: boolean) {
  document.querySelectorAll<HTMLElement>("apm-widget").forEach((el) => {
    el.style.setProperty("display", shown ? "block" : "none", "important");
  });
}

// Signed in = the API token is stored (same check the member pages use). Read on every render, so a login/logout in
// this tab counts from the next page; the storage event covers other tabs. The server render always says "no".
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
function readSignedIn() {
  try { return !!localStorage.getItem("user_token"); } catch { return false; }
}

/**
 * Baccarat-formula floating button (Script Tag Embed), only for signed-in members outside the landing template
 * (rule in showFormulaWidget).
 * - w.js is loaded the first time a page that shows the button is reached; guests never load it.
 * - On a page that must not show it (after w.js already ran, or while it is still loading) the button is hidden,
 *   and shown again on the next page that allows it.
 */
export default function FormulaWidget() {
  const pathname = usePathname();
  const signedIn = useSyncExternalStore(subscribe, readSignedIn, () => false);
  const shown = showFormulaWidget(pathname, signedIn);

  useEffect(() => {
    if (shown) {
      setWidgetShown(true);
      return;
    }
    setWidgetShown(false);
    // the script may still be loading from the previous page and add its button after this ran
    const observer = new MutationObserver(() => setWidgetShown(false));
    observer.observe(document.documentElement, { childList: true });
    return () => observer.disconnect();
  }, [shown]);

  return shown ? <Script id="formula-widget" src={FORMULA_WIDGET_SRC} strategy="afterInteractive" /> : null;
}
