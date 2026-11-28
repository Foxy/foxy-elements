/** The image types the form uploads. */
export const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/gif,image/webp';

export const PLACEHOLDER_IMAGE =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"%3E%3Crect width="40" height="40" fill="%23E8E8E8"/%3E%3C/svg%3E';

/** What a preview loads: the small version of the image where there is one. */
export function previewSrc(
  src: string | undefined,
  getThumbnailUrl: ((src: string) => string) | null | undefined
): string {
  if (!src) return PLACEHOLDER_IMAGE;
  return getThumbnailUrl?.(src) || src;
}

/** For a preview that fails: the image itself in place of its small version, then a placeholder. */
export function previewFallback(src: string | undefined): (evt: Event) => void {
  return evt => {
    const img = evt.currentTarget as HTMLImageElement;
    const tried = img.getAttribute('src');
    if (tried === PLACEHOLDER_IMAGE) return;
    img.setAttribute('src', src && tried !== src ? src : PLACEHOLDER_IMAGE);
  };
}
