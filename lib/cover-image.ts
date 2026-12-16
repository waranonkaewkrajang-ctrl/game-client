/**
 * Covers uploaded through the backend are stored as two WebP files with content-hashed names
 * (…/uploads/covers/{games|providers}/{slug}.{hash}.256.webp and .512.webp) on the image subdomain,
 * cached for a year. The API returns the 512 URL; the browser picks the small one on normal screens
 * and the large one on high-density screens. Any other URL (provider S3, old uploads) is used as is.
 */
const OWN_COVER = /\/uploads\/covers\/(?:games|providers)\/[a-z0-9_-]+\.[0-9a-f]{12}\.512\.webp$/;

export function coverSources(url: string | null | undefined): { src: string; srcSet?: string } | null {
  if (!url) return null;
  if (!OWN_COVER.test(url)) return { src: url };
  const small = url.replace(/\.512\.webp$/, ".256.webp");
  return { src: small, srcSet: `${small} 1x, ${url} 2x` };
}

/** Origin of the image subdomain, for <link rel="preconnect"> (empty when not configured). */
export const IMAGE_ORIGIN = (() => {
  try {
    return process.env.NEXT_PUBLIC_IMAGE_ORIGIN ? new URL(process.env.NEXT_PUBLIC_IMAGE_ORIGIN).origin : "";
  } catch {
    return "";
  }
})();
