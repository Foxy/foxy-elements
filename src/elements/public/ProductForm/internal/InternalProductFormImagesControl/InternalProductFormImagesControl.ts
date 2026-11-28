import type { ProductDefinitionImage, QueuedImage } from '../../types';
import type { ProductForm } from '../../ProductForm';
import type { FormDialog } from '../../../FormDialog/FormDialog';
import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { ImageTooLargeError, isImageUrl } from '../../catalog';
import {
  ACCEPTED_IMAGE_TYPES,
  icon,
  inlineIcon,
  move,
  previewFallback,
  previewSrc,
} from '../fields';
import { rowStyles } from '../styles';
import { classMap } from '../../../../../utils/class-map';
import { css, html } from 'lit-element';

/**
 * A product's images, as a grid of tiles: a click opens an image's dialog (URL,
 * alt text, Remove), and a drag, or the arrow keys, change their order. The
 * last tile adds images. The first image is the main one, and the one the cart
 * shows. In the `summary-item` layout, as for an option value's swatch, each
 * image is a row instead.
 *
 * @element foxy-internal-product-form-images-control
 */
export class InternalProductFormImagesControl extends InternalControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      __pending: { attribute: false },
      __dragFrom: { attribute: false },
      __dragOver: { attribute: false },
      __error: { attribute: false },
      __urlError: { attribute: false },
      __url: { attribute: false },
      __dropping: { attribute: false },
      __filesOver: { attribute: false },
      __alt: { attribute: false },
      __editing: { attribute: false },
      getImages: { attribute: false },
      setImages: { attribute: false },
      limit: { type: Number },
      queue: { attribute: false },
      layout: {},
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      rowStyles,
      css`
        .pd-image {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          align-items: center;
          gap: 0.5rem;
          box-sizing: border-box;
          min-width: 0;
        }

        /* A grid of square tiles, as many to a line as fit. */
        .pd-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
          /* As wide as the padding of the box around them. */
          gap: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
        }

        .pd-tile {
          position: relative;
          display: block;
          box-sizing: border-box;
          aspect-ratio: 1;
          min-width: 0;
          margin: 0;
          padding: 0;
          overflow: hidden;
          border: 0;
          border-radius: 0;
          background: var(--lumo-contrast-5pct);
          color: inherit;
          font: inherit;
          outline: none;
        }

        .pd-tile img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: opacity 0.15s;
        }

        .pd-tile[draggable='true'] {
          cursor: grab;
        }

        /* The image itself, which opens its dialog. */
        .pd-tile-open {
          display: block;
          width: 100%;
          height: 100%;
          margin: 0;
          padding: 0;
          border: 0;
          border-radius: inherit;
          background: transparent;
          cursor: pointer;
          outline: none;
        }

        .pd-tile[draggable='true'] .pd-tile-open {
          cursor: grab;
        }

        .pd-tile-open:hover img {
          opacity: 0.85;
        }

        .pd-tile-open:focus-visible {
          box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct);
        }

        /* Shows the tile can be dragged; the whole tile is the handle, so clicks pass through. */
        .pd-tile-grip {
          position: absolute;
          top: 0.25rem;
          left: 0.25rem;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 1.5rem;
          height: 1.5rem;
          color: white;
          /* No circle behind it: a shadow keeps it readable on light images. */
          filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.8)) drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6));
          pointer-events: none;
        }

        /* Where the dragged image would land, while it is dragged. */
        .pd-tile.pd-dragging {
          opacity: 0.4;
        }

        .pd-add {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.25rem;
          padding: 0.5rem;
          border: 1px dashed var(--lumo-contrast-30pct);
          background: transparent;
          color: var(--lumo-primary-text-color);
          font-size: var(--lumo-font-size-m);
          font-weight: 500;
          line-height: var(--lumo-line-height-xs);
          text-align: center;
          cursor: pointer;
          transition: background-color 0.15s;
        }

        .pd-add:hover {
          background: var(--lumo-contrast-5pct);
        }

        .pd-add .pd-inline-icon {
          width: 1.5rem;
          height: 1.5rem;
          margin: 0;
        }

        /* Files dragged over the box, which a drop uploads. */
        .pd-files-over {
          background-color: var(--lumo-primary-color-10pct);
          box-shadow: inset 0 0 0 1px var(--lumo-primary-color);
          /* The box's corners, so the border isn't cut where the box rounds them off. */
          border-radius: var(--lumo-border-radius);
        }

        /* A file being uploaded or waiting for the save: faded, with what is happening. */
        .pd-tile.pd-pending img {
          opacity: 0.6;
        }

        .pd-tile .pd-spinner {
          position: absolute;
          top: 50%;
          left: 50%;
          margin: -0.5em 0 0 -0.5em;
        }

        .pd-caption {
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          overflow: hidden;
          padding: 0.25rem 0.375rem;
          background: rgba(0, 0, 0, 0.55);
          color: white;
          font-size: var(--lumo-font-size-xxs);
          line-height: var(--lumo-line-height-xs);
          text-align: center;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .pd-tile-remove {
          position: absolute;
          top: 0.25rem;
          right: 0.25rem;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 1.5rem;
          height: 1.5rem;
          margin: 0;
          padding: 0;
          border: 0;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.55);
          color: white;
          cursor: pointer;
          transition: background-color 0.15s, transform 0.15s;
        }

        .pd-tile-remove:hover {
          background: rgba(0, 0, 0, 0.8);
          transform: scale(1.1);
        }

        @media (prefers-reduced-motion: reduce) {
          .pd-tile-remove:hover {
            transform: none;
          }
        }

        /* Centred: the inline icon's gap after text doesn't apply here. */
        .pd-tile-remove .pd-inline-icon {
          margin: 0;
        }

        .pd-tile-remove:focus-visible {
          box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
          outline: none;
        }

        .pd-image img {
          display: block;
          /* About the height of the alt text and URL beside it. */
          width: 2.25rem;
          height: 2.25rem;
          object-fit: cover;
          border-radius: var(--lumo-border-radius-s);
          background: var(--lumo-contrast-5pct);
        }

        /* As a row of another list: no box of its own, and each row pads itself. */
        :host([layout='summary-item']) {
          display: block;
        }

        .pd-rows > :not(.pd-swipe) {
          padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
        }

        /* A row sits in swipe actions with Delete behind it. Swipe actions
           are the summary's row then, so the row inside pads itself and the swipe actions
           don't. */
        .pd-swipe {
          display: block;
          padding: 0;
        }

        .pd-swipe > .pd-image {
          padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
        }

        /* A file being uploaded: its preview faded, and a spinner while it is under way. */
        .pd-pending .pd-open {
          grid-template-columns: 2.25rem minmax(0, 1fr) auto;
        }

        .pd-pending img {
          opacity: 0.6;
        }

        .pd-spinner {
          box-sizing: border-box;
          width: 1em;
          height: 1em;
          border: 2px solid var(--lumo-contrast-20pct);
          border-top-color: var(--lumo-primary-color);
          border-radius: 50%;
          animation: pd-spin 0.8s linear infinite;
        }

        .pd-spinner-waiting {
          border-top-color: var(--lumo-contrast-20pct);
          animation: none;
        }

        @keyframes pd-spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .pd-spinner {
            animation: none;
          }
        }

        /* The whole row opens the image's dialog. */
        .pd-image.pd-viewing {
          cursor: pointer;
          transition: background-color 0.15s;
        }

        /* Over the swipe actions' own background, which the summary gives its rows. */
        .pd-image.pd-viewing:hover {
          background-color: var(--lumo-contrast-5pct);
        }

        /* The thumbnail, alt text and URL; a button unless locked. */
        .pd-open {
          display: grid;
          grid-template-columns: 2.25rem minmax(0, 1fr);
          align-items: center;
          gap: 0.75rem;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          margin: 0;
          padding: 0;
          border: 0;
          border-radius: var(--lumo-border-radius-s);
          background: transparent;
          color: inherit;
          font: inherit;
          text-align: left;
          cursor: pointer;
          outline: none;
        }

        .pd-open:focus-visible {
          box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
        }

        div.pd-open {
          cursor: default;
        }

        .pd-alt {
          overflow: hidden;
          font-weight: 500;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .pd-no-alt {
          color: var(--lumo-tertiary-text-color);
          font-weight: 400;
        }

        .pd-src {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      `,
    ];
  }

  /** Reads images other than the form's own, such as a variant's. Uploads still use the form's product. */
  getImages: (() => ProductDefinitionImage[]) | null = null;

  /** Keeps the images that `getImages` reads. */
  setImages: ((images: ProductDefinitionImage[]) => void) | null = null;

  /** How many images it takes, such as one for an option value's swatch; null for no limit. */
  limit: number | null = null;

  /**
   * Whether a product that isn't created yet keeps picked files for its save to upload, as
   * its own images. Off, such a product takes images by URL only.
   */
  queue = true;

  /**
   * `summary-item` draws only the rows, with no title or box of their own, so the control
   * can be a row of another summary list, such as a value's swatch beside its color.
   */
  layout: 'summary-item' | null = null;

  /** Files being uploaded, in order: a local preview each, and whether it is under way. */
  private __pending: { id: number; name: string; preview: string; uploading: boolean }[] = [];

  private __nextPendingId = 0;

  private __error = '';

  /** The URL typed in the add dialog, and why it was refused. */
  private __url = '';

  /** The alt text typed for the image added by its URL, or for the one being edited. */
  private __alt = '';

  /** The position of the image whose dialog is open. */
  private __editing: number | null = null;

  /** Whether files are dragged over the add dialog's drop zone. */
  private __dropping = false;

  /** Whether files are dragged over the Images box, which takes them as the dialog's drop zone does. */
  private __filesOver = false;

  private __urlError = '';

  /** A selector for what takes focus once an image moves. */
  private __focusNext = '';

  /** The position of the image being dragged, and of the one it is over. */
  private __dragFrom: number | null = null;

  private __dragOver: number | null = null;

  renderControl(): TemplateResult {
    const form = this.nucleon as ProductForm | null;
    const images = this.__images;
    const locked = this.disabled || this.readonly;
    // A product that isn't created yet keeps the files, and its save uploads them.
    const isNew = !form?.data;
    const canUpload =
      ((isNew && this.queue) || !!form?.data?._links['fx:create_upload_url']) && !locked;
    // Queued files and their failed uploads are the product's own images.
    const failed = this.queue ? form?.failedImageUploads ?? [] : [];
    const full = this.limit !== null && images.length + this.__pending.length >= this.limit;
    const error =
      this.__error ||
      (failed.length ? this.t('error_upload_after_save', { files: failed.join(', ') }) : '');

    // With no title of its own, such as an option value's swatch image under "Swatch".
    const title = this.t('label');

    const dialogs = html`
      <foxy-form-dialog
        infer=""
        header="add"
        data-testid="images-add-dialog"
        alert
        closable
        .form=${() => this.__renderAddDialogBody(canUpload)}
      >
      </foxy-form-dialog>
      <foxy-form-dialog
        infer=""
        header="edit"
        data-testid="images-edit-dialog"
        alert
        closable
        .form=${() => this.__renderEditDialogBody()}
      >
      </foxy-form-dialog>
    `;

    // A row of another list: the rows alone, each padding itself as that list's rows are.
    if (this.layout === 'summary-item') {
      return html`
        <div class="pd-rows grid" style="gap: 1px">
          ${images.map((image, index) => this.__renderImage(image, index, images, locked))}
          ${this.__pending.map(pending => this.__renderPending(pending))}
          ${locked || full
            ? ''
            : html`
                <div class="flex flex-wrap items-center" style="gap: 0.5rem">
                  <foxy-internal-button
                    theme="tertiary-inline"
                    class="text-m"
                    data-testid="images-add"
                    aria-haspopup="dialog"
                    @click=${(evt: Event) => this.__openAdd(evt.currentTarget as HTMLElement)}
                  >
                    ${this.t('add')} ${inlineIcon('add', 'images-add-icon')}
                  </foxy-internal-button>
                  ${error
                    ? html`<p class="text-s text-error w-full" role="alert">${error}</p>`
                    : ''}
                </div>
              `}
        </div>
        ${dialogs}
      `;
    }

    const reorderable = images.length > 1 && !locked;
    // Files dropped on the box upload as those dropped in the add dialog do; an image being
    // reordered is not a file.
    const takesFiles = (evt: DragEvent) =>
      canUpload && !full && !!evt.dataTransfer?.types.includes('Files');
    // While an image is dragged, the tiles show the order a drop there would give.
    const from = this.__dragFrom;
    const over = this.__dragOver;
    const shown = from !== null && over !== null ? move(images, from, over) : images;

    // One row of a summary, as the Description field is: its label, the grid, then notes.
    return html`
      <foxy-internal-summary-control
        infer=""
        data-testid="images-box"
        .label=${''}
        .helperText=${''}
      >
        <div
          class="leading-xs grid gap-xs ${this.__filesOver ? 'pd-files-over' : ''}"
          data-testid="images-drop"
          @dragenter=${(evt: DragEvent) => {
            if (!takesFiles(evt)) return;
            evt.preventDefault();
            this.__filesOver = true;
          }}
          @dragover=${(evt: DragEvent) => {
            if (!takesFiles(evt)) return;
            evt.preventDefault();
            if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'copy';
          }}
          @dragleave=${(evt: DragEvent) => {
            // Leaving for a tile inside the box is still over the box.
            const to = evt.relatedTarget as Node | null;
            if (!to || !(evt.currentTarget as Node).contains(to)) this.__filesOver = false;
          }}
          @drop=${(evt: DragEvent) => {
            if (!takesFiles(evt)) return;
            evt.preventDefault();
            this.__filesOver = false;
            this.__takeFiles(evt.dataTransfer?.files);
          }}
        >
          <div class="flex items-center justify-between gap-s mb-xs">
            <p class="text-m text-body" data-testid="images-title" ?hidden=${!title}>${title}</p>
            ${this.__resetKey && !locked
              ? html`
                  <foxy-internal-button
                    theme="tertiary-inline"
                    class="text-m"
                    data-testid="images-reset"
                    @click=${() => this.__useInherited()}
                  >
                    ${this.t(this.__resetKey)}
                  </foxy-internal-button>
                `
              : ''}
          </div>
          <div
            class="pd-grid"
            data-testid="images"
            @dragover=${(evt: DragEvent) => {
              if (this.__dragFrom === null) return;
              evt.preventDefault();
              const slot = this.__slotAt(evt.clientX, evt.clientY);
              if (slot !== null) this.__dragOver = slot;
            }}
            @drop=${(evt: DragEvent) => {
              if (this.__dragFrom === null) return;
              evt.preventDefault();
              const from = this.__dragFrom;
              const to = this.__dragOver ?? from;
              this.__endDrag();
              if (from !== to) this.__changeImages(move(images, from, to));
            }}
          >
            ${shown.map((image, index) =>
              this.__renderTile(image, index, images, locked, reorderable)
            )}
            ${this.__pending.map(pending =>
              this.__renderPendingTile(pending, pending.uploading ? 'uploading' : 'waiting')
            )}
            ${(this.queue ? form?.queuedImages ?? [] : []).map(queued =>
              this.__renderQueued(queued, locked)
            )}
            ${locked || full
              ? ''
              : html`
                  <button
                    type="button"
                    class="pd-tile pd-add"
                    data-testid="images-add"
                    aria-haspopup="dialog"
                    @click=${(evt: Event) => this.__openAdd(evt.currentTarget as HTMLElement)}
                  >
                    ${inlineIcon('add', 'images-add-icon')}
                    <span>${this.t('add_button')}</span>
                  </button>
                `}
          </div>
          ${error
            ? html`<p class="text-xs text-error" style="max-width: 32rem" role="alert">${error}</p>`
            : ''}
        </div>
      </foxy-internal-summary-control>
      ${dialogs}
    `;
  }

  /** Upload files, or add an image by its URL: the body of the add dialog. */
  private __renderAddDialogBody(canUpload: boolean) {
    const hasFiles = (evt: DragEvent) => !!evt.dataTransfer?.types.includes('Files');

    return html`
      <div class="grid gap-m font-lumo">
        ${canUpload
          ? html`
              <label
                class=${classMap({
                  'flex flex-col items-center justify-center gap-xs text-center': true,
                  'p-l rounded-l border border-dashed cursor-pointer transition-colors': true,
                  'focus-within-ring-2 focus-within-ring-primary-50': true,
                  'border-primary bg-primary-10': this.__dropping,
                  'border-contrast-30 hover-bg-contrast-5': !this.__dropping,
                })}
                style="min-height: 9rem"
                data-testid="add-images"
                @dragenter=${(evt: DragEvent) => {
                  if (!hasFiles(evt)) return;
                  evt.preventDefault();
                  this.__dropping = true;
                }}
                @dragover=${(evt: DragEvent) => {
                  if (!hasFiles(evt)) return;
                  evt.preventDefault();
                  if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'copy';
                }}
                @dragleave=${(evt: DragEvent) => {
                  // Leaving for a child of the zone is still over the zone.
                  const to = evt.relatedTarget as Node | null;
                  if (!to || !(evt.currentTarget as Node).contains(to)) this.__dropping = false;
                }}
                @drop=${(evt: DragEvent) => {
                  evt.preventDefault();
                  this.__dropping = false;
                  this.__takeFiles(evt.dataTransfer?.files);
                }}
              >
                <svg
                  class="text-primary"
                  style="width: 2rem; height: 2rem"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke-width="1.5"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                  />
                </svg>
                <span class="text-m font-medium text-body">${this.t('drop_title')}</span>
                <span class="text-s text-secondary">${this.t('drop_hint')}</span>
                <input
                  class="sr-only"
                  type="file"
                  data-testid="add-images-input"
                  accept=${ACCEPTED_IMAGE_TYPES}
                  ?multiple=${this.limit !== 1}
                  @change=${(evt: Event) => {
                    const input = evt.currentTarget as HTMLInputElement;
                    this.__takeFiles(input.files);
                    input.value = '';
                  }}
                />
              </label>

              <div class="flex items-center gap-s text-s text-secondary" data-testid="images-or">
                <span class="flex-1 border-t border-contrast-10"></span>
                ${this.t('or')}
                <span class="flex-1 border-t border-contrast-10"></span>
              </div>
            `
          : html`
              <p class="text-m text-secondary text-center" data-testid="save-first">
                ${this.t('no_upload')}
              </p>
            `}
        ${this.__renderImageFields(() => this.__addByUrl())}

        <foxy-internal-button
          theme="primary"
          data-testid="images-url-add"
          ?disabled=${!this.__url.trim()}
          @click=${() => this.__addByUrl()}
        >
          ${this.t('url_add')}
        </foxy-internal-button>
      </div>
    `;
  }

  /** The URL and alt text of an image, in the add dialog and in an image's own. */
  private __renderImageFields(onEnter: () => void) {
    return html`
      <div class="grid gap-xs">
        <foxy-internal-summary-control infer="" .label=${''} .helperText=${''}>
          <foxy-internal-text-control
            layout="summary-item"
            infer="url"
            placeholder="https://"
            data-testid="images-url-input"
            .getValue=${() => this.__url}
            .setValue=${(value: string) => {
              this.__url = value;
              this.__urlError = '';
            }}
            @keydown=${(evt: KeyboardEvent) => {
              if (evt.key !== 'Enter') return;
              evt.preventDefault();
              onEnter();
            }}
          >
          </foxy-internal-text-control>
        </foxy-internal-summary-control>
        ${this.__urlError
          ? html`<p class="text-s text-error" role="alert" data-testid="images-url-error">
              ${this.__urlError}
            </p>`
          : ''}
      </div>

      <foxy-internal-summary-control infer="" .label=${''} .helperText=${''}>
        <foxy-internal-text-area-control
          layout="summary-item"
          infer=""
          rows="2"
          data-testid="images-alt-input"
          placeholder=${this.__defaultAlt}
          .label=${this.t('alt_label')}
          .helperText=${this.t('alt_helper_text')}
          .getValue=${() => this.__alt}
          .setValue=${(value: string) => (this.__alt = value)}
        >
        </foxy-internal-text-area-control>
      </foxy-internal-summary-control>
    `;
  }

  /** An image's own dialog: its URL and alt text, and Remove. */
  private __renderEditDialogBody() {
    const index = this.__editing;
    const image = index === null ? undefined : this.__images[index];
    if (!image) return html``;
    const url = this.__url.trim();

    return html`
      <div class="grid gap-m font-lumo">
        <img
          class="block w-full rounded bg-contrast-5"
          style="height: 10rem; object-fit: contain"
          data-testid="images-edit-preview"
          src=${isImageUrl(url) ? url : image.src}
          alt=""
        />

        ${this.__renderImageFields(() => this.__saveEdit())}

        <div class="grid grid-cols-2 gap-m">
          <foxy-internal-button
            theme="error"
            data-testid="images-edit-remove"
            @click=${() => this.__removeEdited()}
          >
            ${this.t('remove')}
          </foxy-internal-button>
          <foxy-internal-button
            theme="primary"
            data-testid="images-edit-done"
            ?disabled=${!url}
            @click=${() => this.__saveEdit()}
          >
            ${this.t('done')}
          </foxy-internal-button>
        </div>
      </div>
    `;
  }

  private get __editDialog() {
    return this.renderRoot.querySelector<FormDialog>('[data-testid="images-edit-dialog"]');
  }

  private get __addDialog() {
    return this.renderRoot.querySelector<FormDialog>('[data-testid="images-add-dialog"]');
  }

  private __renderImage(
    image: ProductDefinitionImage,
    index: number,
    images: ProductDefinitionImage[],
    locked: boolean
  ) {
    const content = html`
      <img
        src=${previewSrc(image.src, (this.nucleon as ProductForm | null)?.getThumbnailUrl)}
        alt=""
        draggable="false"
        @error=${previewFallback(image.src)}
      />
      <span class="grid" style="min-width: 0; gap: 0.125rem">
        <span class="pd-alt ${image.alt ? '' : 'pd-no-alt'}" data-testid="image-alt">
          ${image.alt || this.t('no_alt')}
        </span>
        <span class="pd-src text-xs text-secondary" data-testid="image-url">${image.src}</span>
      </span>
    `;

    if (locked) {
      return html`
        <div class="pd-image" data-testid="image">
          <div class="pd-open">${content}</div>
        </div>
      `;
    }

    return html`
      <foxy-swipe-actions class="pd-swipe" data-testid="image-swipe">
        <div
          class="pd-image pd-viewing"
          data-testid="image"
          @click=${(evt: Event) => {
            // A click anywhere in the row opens its dialog.
            const row = evt.currentTarget as HTMLElement;
            const opener = row.querySelector<HTMLElement>('[data-testid="image-open"]');
            if (opener) this.__openEdit(index, opener);
          }}
        >
          <button type="button" class="pd-open" data-testid="image-open" title=${this.t('edit')}>
            ${content}
          </button>
        </div>
        <foxy-internal-button
          slot="action"
          theme="primary error"
          class="h-full rounded-none"
          data-testid="image-remove"
          @click=${() => this.__changeImages(images.filter((_, i) => i !== index))}
        >
          ${this.t('delete')}
        </foxy-internal-button>
      </foxy-swipe-actions>
    `;
  }

  /**
   * An image's tile in the grid: a click opens its dialog, a drag or the arrow keys
   * move it, and its x deletes it. Its alt text is only for screen readers.
   */
  private __renderTile(
    image: ProductDefinitionImage,
    index: number,
    images: ProductDefinitionImage[],
    locked: boolean,
    reorderable: boolean
  ) {
    const name = image.alt || this.t('no_alt');
    const thumbnail = html`
      <img
        src=${previewSrc(image.src, (this.nucleon as ProductForm | null)?.getThumbnailUrl)}
        alt=""
        draggable="false"
        @error=${previewFallback(image.src)}
      />
    `;

    if (locked) {
      return html`
        <div class="pd-tile" data-testid="image" data-index=${index} role="img" aria-label=${name}>
          ${thumbnail}
        </div>
      `;
    }

    const moveTo = (to: number) => {
      if (to < 0 || to >= images.length) return;
      this.__changeImages(move(images, index, to));
      this.__focusNext = `[data-testid="image"][data-index="${to}"]`;
    };

    return html`
      <div
        class="pd-tile ${this.__dragFrom !== null && this.__dragOver === index
          ? 'pd-dragging'
          : ''}"
        data-testid="image-tile"
        draggable=${reorderable ? 'true' : 'false'}
        @dragstart=${(evt: DragEvent) => {
          if (evt.dataTransfer) {
            // Firefox starts a drag only when it carries data.
            evt.dataTransfer.setData('text/plain', String(index));
            evt.dataTransfer.effectAllowed = 'move';
            const tile = evt.currentTarget as HTMLElement;
            evt.dataTransfer.setDragImage(tile, tile.offsetWidth / 2, tile.offsetHeight / 2);
          }
          this.__dragFrom = index;
          this.__dragOver = index;
        }}
        @dragend=${this.__endDrag}
      >
        <button
          type="button"
          class="pd-tile-open"
          data-testid="image"
          data-index=${index}
          title=${this.t('edit')}
          aria-label=${reorderable ? `${name}. ${this.t('drag')}` : name}
          @click=${(evt: Event) => this.__openEdit(index, evt.currentTarget as HTMLElement)}
          @keydown=${(evt: KeyboardEvent) => {
            if (!reorderable) return;
            const back = evt.key === 'ArrowLeft' || evt.key === 'ArrowUp';
            const step = back ? -1 : evt.key === 'ArrowRight' || evt.key === 'ArrowDown' ? 1 : 0;
            if (!step) return;
            evt.preventDefault();
            moveTo(index + step);
          }}
        >
          ${thumbnail}
        </button>
        ${reorderable
          ? html`<span class="pd-tile-grip" data-testid="image-grip" aria-hidden="true">
              ${icon('grip')}
            </span>`
          : ''}
        <button
          type="button"
          class="pd-tile-remove"
          data-testid="image-remove"
          aria-label=${`${this.t('delete')} ${name}`}
          title=${this.t('delete')}
          @click=${() => this.__changeImages(images.filter((_, i) => i !== index))}
        >
          ${inlineIcon('remove', 'image-remove-icon')}
        </button>
      </div>
    `;
  }

  /**
   * A file being uploaded or waiting for the save, as a tile: its local preview,
   * faded, with what is happening to it. `remove`, when given, takes it back.
   */
  private __renderPendingTile(
    pending: { name: string; preview: string; uploading: boolean },
    state: string,
    testid = 'image-pending',
    remove?: () => void
  ) {
    return html`
      <div class="pd-tile pd-pending" data-testid=${testid} role="status" title=${pending.name}>
        <img src=${pending.preview} alt="" @error=${previewFallback(pending.preview)} />
        <span
          class="pd-spinner ${pending.uploading ? '' : 'pd-spinner-waiting'}"
          aria-hidden="true"
        ></span>
        <span class="sr-only" data-testid="image-pending-name">${pending.name}</span>
        <span class="pd-caption" data-testid="image-pending-state">${this.t(state)}</span>
        ${remove
          ? html`
              <button
                type="button"
                class="pd-tile-remove"
                data-testid="${testid}-remove"
                aria-label=${`${this.t('delete')} ${pending.name}`}
                @click=${remove}
              >
                ${inlineIcon('remove', `${testid}-remove-icon`)}
              </button>
            `
          : ''}
      </div>
    `;
  }

  /**
   * A file kept for a product that isn't created yet: its local preview, and an x
   * that takes it back until the save that uploads it starts.
   */
  private __renderQueued(queued: QueuedImage, locked: boolean) {
    const form = this.nucleon as ProductForm;
    const saving = form.in('busy');
    return this.__renderPendingTile(
      { name: queued.file.name, preview: queued.preview, uploading: saving },
      saving ? 'uploading' : 'upload_on_save',
      'image-queued',
      saving || locked ? undefined : () => form.unqueueImage(queued.id)
    );
  }

  /** A file being uploaded: its local preview, its name, and whether it is under way. */
  private __renderPending(
    pending: { name: string; preview: string; uploading: boolean },
    state = pending.uploading ? 'uploading' : 'waiting',
    testid = 'image-pending'
  ) {
    return html`
      <div class="pd-image pd-pending" data-testid=${testid} role="status">
        <div class="pd-open">
          <img src=${pending.preview} alt="" @error=${previewFallback(pending.preview)} />
          <span class="grid" style="min-width: 0; gap: 0.125rem">
            <span class="pd-alt" data-testid="image-pending-name">${pending.name}</span>
            <span class="pd-src text-xs text-secondary" data-testid="image-pending-state">
              ${this.t(state)}
            </span>
          </span>
          <span
            class="pd-spinner ${pending.uploading ? '' : 'pd-spinner-waiting'}"
            aria-hidden="true"
          ></span>
        </div>
      </div>
    `;
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    if (!this.__focusNext) return;
    this.renderRoot.querySelector<HTMLElement>(this.__focusNext)?.focus();
    this.__focusNext = '';
  }

  private __openAdd(opener: HTMLElement) {
    this.__url = '';
    this.__alt = '';
    this.__urlError = '';
    this.__dropping = false;
    this.__addDialog?.show(opener);
  }

  private __openEdit(index: number, opener: HTMLElement) {
    const image = this.__images[index];
    if (!image) return;
    this.__editing = index;
    this.__url = image.src;
    this.__alt = image.alt ?? '';
    this.__urlError = '';
    this.__editDialog?.show(opener);
  }

  private __saveEdit() {
    const index = this.__editing;
    if (index === null) return;
    const src = this.__url.trim();
    if (!isImageUrl(src)) {
      this.__urlError = this.t('url_invalid');
      return;
    }
    // Left blank, as in the add dialog, it gets the starting alt text its placeholder shows.
    const alt = this.__alt.trim() || this.__defaultAlt;
    this.__changeImages(this.__images.map((image, i) => (i === index ? { src, alt } : image)));
    this.__editDialog?.hide();
  }

  private __removeEdited() {
    const index = this.__editing;
    if (index !== null) this.__changeImages(this.__images.filter((_, i) => i !== index));
    this.__editDialog?.hide();
  }

  private __addByUrl() {
    const src = this.__url.trim();
    if (!isImageUrl(src)) {
      this.__urlError = this.t('url_invalid');
      return;
    }
    const alt = this.__alt.trim() || this.__defaultAlt;
    const images = [...this.__images, { src, alt }];
    this.__changeImages(this.limit === null ? images : images.slice(-this.limit));
    this.__addDialog?.hide();
  }

  /** A starting point the merchant should replace with a real description. */
  private get __defaultAlt(): string {
    const form = this.nucleon as ProductForm | null;
    const name = form?.form.definition?.name || form?.data?.compiled_definition?.name || '';
    return name ? this.t('alt_default', { name }) : '';
  }

  /**
   * The position of the tile at the pointer, while an image is dragged; between
   * tiles, null. The tiles show the order a drop would give, so the tile under
   * the pointer is where the image would land.
   */
  private __slotAt(clientX: number, clientY: number): number | null {
    const tiles = this.renderRoot.querySelectorAll<HTMLElement>('[data-testid="image"]');
    const index = Array.from(tiles).findIndex(tile => {
      const rect = tile.getBoundingClientRect();
      return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      );
    });
    return index === -1 ? null : index;
  }

  private __endDrag() {
    this.__dragFrom = null;
    this.__dragOver = null;
  }

  /**
   * The words for going back to the parent's or template's images, while the product has
   * its own copy and something to inherit from; otherwise null.
   */
  private get __resetKey(): string | null {
    if (this.getImages) return null;
    const form = this.nucleon as ProductForm | null;
    const parent = form?.parentProduct;
    const own = form?.form.definition?.images;
    if (!parent || own === undefined || own === null) return null;
    return parent.product_type === 'template' ? 'use_template' : 'use_parent';
  }

  /** Drops the product's own images, so it inherits its parent's or template's again. */
  private __useInherited() {
    const form = this.nucleon as ProductForm | null;
    if (!form) return;
    const definition = { ...form.form.definition };
    delete definition.images;
    form.edit({ definition });
  }

  /**
   * The images shown and edited: the product's own, or, while it has none of its own,
   * its parent's or template's. Any change saves the whole list as its own, so the
   * first change makes a copy and breaks the link. The API inherits a missing or null
   * list only; an empty one is the product's own, with no images.
   */
  private get __images(): ProductDefinitionImage[] {
    if (this.getImages) return this.getImages();
    const form = this.nucleon as ProductForm | null;
    const own = form?.form.definition?.images;
    if (own !== undefined && own !== null) return own;
    const parent = form?.parentProduct;
    return (parent?.compiled_definition ?? parent?.definition)?.images ?? [];
  }

  // Not `__setImages`: Lit keeps the `setImages` property's value under that name.
  private __changeImages(images: ProductDefinitionImage[]) {
    if (this.setImages) return this.setImages(images);
    const form = this.nucleon as ProductForm | null;
    form?.edit({ definition: { ...form.form.definition, images } });
  }

  /**
   * Uploads files picked or dropped in the add dialog, which closes. A product
   * that isn't created yet keeps them for its save to upload.
   */
  private __takeFiles(list: FileList | null | undefined) {
    const room = this.limit === null ? Infinity : this.limit - this.__images.length;
    const files = Array.from(list ?? []).slice(0, Math.max(0, room));
    const form = this.nucleon as ProductForm | null;
    if (files.length === 0 || !form) return;

    if (form.data) {
      this.__upload(files);
    } else if (this.queue) {
      const [tooLarge] = form.queueImages(files);
      this.__error = tooLarge ? this.t('error_too_large', { file: tooLarge.name }) : '';
    }

    this.__addDialog?.hide();
  }

  private async __upload(files: File[]) {
    const form = this.nucleon as ProductForm | null;
    if (!form) return;

    this.__error = '';
    const entries = files.map(file => ({
      id: this.__nextPendingId++,
      name: file.name,
      preview: URL.createObjectURL(file),
      uploading: false,
    }));
    this.__pending = [...this.__pending, ...entries];

    // One at a time, so the rows finish in the order they were picked.
    for (const [index, entry] of entries.entries()) {
      const file = files[index];
      this.__pending = this.__pending.map(p => (p.id === entry.id ? { ...p, uploading: true } : p));
      try {
        const src = await form.uploadImage(file);
        this.__changeImages([...this.__images, { src, alt: this.__defaultAlt }]);
      } catch (err) {
        const key = err instanceof ImageTooLargeError ? 'error_too_large' : 'error_upload';
        this.__error = this.t(key, { file: file.name });
      } finally {
        URL.revokeObjectURL(entry.preview);
        this.__pending = this.__pending.filter(p => p.id !== entry.id);
      }
    }
  }
}
