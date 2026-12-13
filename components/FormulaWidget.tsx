"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { FORMULA_WIDGET_HIDDEN_PATHS, FORMULA_WIDGET_SRC } from "@/lib/formula-widget";

/** w.js puts one <apm-widget> on <html> with inline `display:block !important`, so a stylesheet cannot hide it —
 *  the inline value itself is switched. */
function setWidgetShown(shown: boolean) {
  document.querySelectorAll<HTMLElement>("apm-widget").forEach((el) => {
    el.style.setProperty("display", shown ? "block" : "none", "important");
  });
}

/**
 * Baccarat-formula floating button (Script Tag Embed) on every page except FORMULA_WIDGET_HIDDEN_PATHS.
 * - Opening a hidden page first: the script is not loaded at all.
 * - Navigating to a hidden page after the script ran (or while it is still loading): the button is hidden while on
 *   that page and shown again on the next one.
 */
export default function FormulaWidget() {
  const pathname = usePathname();
  const hidden = FORMULA_WIDGET_HIDDEN_PATHS.has(pathname);

  useEffect(() => {
    if (!hidden) {
      setWidgetShown(true);
      return;
    }
    setWidgetShown(false);
    // the script may still be loading from the previous page and add its button after this ran
    const observer = new MutationObserver(() => setWidgetShown(false));
    observer.observe(document.documentElement, { childList: true });
    return () => observer.disconnect();
  }, [hidden]);

  return hidden ? null : <Script id="formula-widget" src={FORMULA_WIDGET_SRC} strategy="afterInteractive" />;
}
