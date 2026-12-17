import type { TemplateResult } from 'lit-html';

import { ifDefined } from 'lit-html/directives/if-defined';
import { html } from 'lit-html';

/** The image types the form uploads. */
export const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/gif,image/webp';

const PLACEHOLDER_IMAGE =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"%3E%3Crect width="40" height="40" fill="%23E8E8E8"/%3E%3C/svg%3E';

/** What a preview loads: the small version of the image where there is one. */
function previewSrc(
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

/** A preview of an image, small where the form can make it small, and as the image itself when that fails. */
export function previewImage(
  src: string | undefined,
  form: { getThumbnailUrl?: ((src: string) => string) | null } | null | undefined,
  attrs: { class?: string; draggable?: 'false' } = {}
): TemplateResult {
  return html`<img
    class=${ifDefined(attrs.class)}
    src=${previewSrc(src, form?.getThumbnailUrl)}
    alt=""
    draggable=${ifDefined(attrs.draggable)}
    @error=${previewFallback(src)}
  />`;
}

/**
 * The listeners of a zone that takes files dropped on it. A drag that carries no file isn't
 * the zone's, and leaving for something inside the zone is still over it.
 */
export function fileDrop(params: {
  accepts: (evt: DragEvent) => boolean;
  setOver: (over: boolean) => void;
  onFiles: (files: FileList | null | undefined) => void;
}): Record<'dragenter' | 'dragover' | 'dragleave' | 'drop', (evt: DragEvent) => void> {
  return {
    dragenter: evt => {
      if (!params.accepts(evt)) return;
      evt.preventDefault();
      params.setOver(true);
    },
    dragover: evt => {
      if (!params.accepts(evt)) return;
      evt.preventDefault();
      if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'copy';
    },
    dragleave: evt => {
      const to = evt.relatedTarget as Node | null;
      if (!to || !(evt.currentTarget as Node).contains(to)) params.setOver(false);
    },
    drop: evt => {
      if (!params.accepts(evt)) return;
      evt.preventDefault();
      params.setOver(false);
      params.onFiles(evt.dataTransfer?.files);
    },
  };
}
