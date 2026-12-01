/**
 * Minimal GA4 event helper for the public site.
 * The base gtag tag lives in __root.tsx (G-3TF52JE73H). This helper
 * no-ops when gtag is unavailable (ad blockers, SSR) so callers never
 * need their own guards.
 */
export function trackEvent(
  name: string,
  params?: Record<string, string | number | boolean>,
): void {
  if (typeof window === "undefined") return;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== "function") return;
  gtag("event", name, params ?? {});
}
