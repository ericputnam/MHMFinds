// Shared (client + server) rules for mod images entered by hand in the admin
// forms. Kept free of server-only imports so the form component can use it.

/** Content types the admin image upload accepts. SVG is deliberately excluded. */
export const ALLOWED_UPLOAD_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

/** 15 MB — big enough for full-size Patreon PNG previews. */
export const MAX_UPLOAD_IMAGE_BYTES = 15 * 1024 * 1024;

// Image hosts whose addresses can't be stored as-is: Patreon post images are
// signed URLs (token-hash / token-time) that expire, and the host isn't in
// next.config.js images.remotePatterns, so /_next/image rejects them with 400.
const REHOST_HOSTNAME_SUFFIXES = ['patreonusercontent.com'];

/** True when an image URL must be copied to our own Blob storage before saving. */
export function needsRehost(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const { hostname } = new URL(url);
    return REHOST_HOSTNAME_SUFFIXES.some(
      (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

/**
 * Creator image uploads (/api/creator/upload-image/) land in a public Blob
 * store, so each creator gets a rolling 24-hour cap. A mod is a thumbnail plus
 * a handful of previews; 60 covers several mods a day with room to retry.
 */
export const CREATOR_IMAGE_UPLOADS_PER_DAY = 60;

/** Blob folder for one creator's images. The upload route only signs paths under it. */
export function creatorImagePrefix(userId: string): string {
  return `creators/${userId}/images/`;
}

/** Lowercase, URL-safe version of an uploaded file's name for the Blob path. */
export function safeImageName(filename: string): string {
  const cleaned = filename.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^[-.]+/, '');
  return cleaned.slice(-80) || 'image';
}
