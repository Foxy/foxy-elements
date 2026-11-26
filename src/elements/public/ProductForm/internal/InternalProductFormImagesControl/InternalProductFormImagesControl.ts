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
 * A product's images, a row each in an Images summary: upload, alt text,
 * remove, and their order. Uploads go straight to storage when picked, so the
 * product must be saved first. The first image is the main one, and the one
 * the cart shows.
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
      __alt: { attribute: false },
      __editing: { attribute: false },
      __editMode: { attribute: false },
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

        /* While an image is dragged, the rows between it and where it would land slide
           out of the way. Only then: a drop changes the order and drops the transforms in
           one render, which must not animate. */
        .pd-image.pd-sorting {
          position: relative;
          transition: transform 0.15s ease;
        }

        .pd-image.pd-dragging {
          z-index: 1;
          opacity: 0.4;
        }

        @media (prefers-reduced-motion: reduce) {
          .pd-image.pd-sorting {
            transition: none;
          }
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

        /* Reordering, the whole row is the drag handle; the grip only shows it. */
        .pd-image.pd-editing {
          grid-template-columns: auto minmax(0, 1fr);
          cursor: grab;
          outline: none;
        }

        .pd-image.pd-editing:focus-visible {
          box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct);
        }

        .pd-grip {
          display: inline-flex;
          color: var(--lumo-tertiary-text-color);
        }

        .pd-image.pd-editing:hover .pd-grip {
          color: var(--lumo-body-text-color);
        }

        /* As a row of another list: no box of its own, and each row pads itself. */
        :host([layout='summary-item']) {
          display: block;
        }

        .pd-rows > :not(.pd-swipe) {
          padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
        }

        /* Out of reordering, a row sits in swipe actions with Delete behind it. Swipe actions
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

        /* Out of reordering, the whole row opens the image's dialog. */
        .pd-image.pd-viewing {
          cursor: pointer;
          transition: background-color 0.15s;
        }

        /* Over the swipe actions' own background, which the summary gives its rows. */
        .pd-image.pd-viewing:hover {
          background-color: var(--lumo-contrast-5pct);
        }

        /* The thumbnail, alt text and URL; a button out of editing. */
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

  /** Whether the list shows its drag handles and remove buttons in place of opening a dialog. */
  private __editMode = false;

  /** Whether files are dragged over the add dialog's drop zone. */
  private __dropping = false;

  private __urlError = '';

  /** A selector for what takes focus once an image moves. */
  private __focusNext = '';

  /** The position of the image being dragged, and of the one it is over. */
  private __dragFrom: number | null = null;

  private __dragOver: number | null = null;

  renderControl(): TemplateResult {
    const form = this.nucleon as ProductForm | null;
    const images = this.__images;
    const inherited = form?.data?.compiled_definition?.images ?? [];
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

    const note =
      images.length === 0 && inherited.length > 0 && !this.getImages
        ? this.t('inherited', { count: inherited.length })
        : '';

    // With no title of its own, such as an option value's swatch image under "Swatch".
    const title = this.t('label');
    const reorderable = images.length > 1 && !locked;

    const rows = html`
      ${images.map((image, index) => this.__renderImage(image, index, images, locked))}
      ${this.__pending.map(pending => this.__renderPending(pending))}
      ${(this.queue ? form?.queuedImages ?? [] : []).map(queued =>
        this.__renderQueued(queued, locked)
      )}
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
              ${error ? html`<p class="text-s text-error w-full" role="alert">${error}</p>` : ''}
            </div>
          `}
    `;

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
      return html`<div class="pd-rows grid" style="gap: 1px">${rows}</div>
        ${dialogs}`;
    }

    return html`
      <div class="leading-s mb-s" ?hidden=${!title && !reorderable && !note}>
        <div class="flex items-center justify-between gap-s">
          <p class="font-medium text-body text-l" data-testid="images-title">${title}</p>
          ${reorderable
            ? html`
                <foxy-internal-button
                  theme="tertiary-inline"
                  class="text-m"
                  data-testid="images-edit-toggle"
                  aria-pressed=${this.__editMode ? 'true' : 'false'}
                  @click=${() => this.__setEditMode(!this.__editMode)}
                >
                  ${this.t(this.__editMode ? 'done' : 'reorder')}
                  ${inlineIcon(this.__editMode ? 'done' : 'reorder', 'images-edit-toggle-icon')}
                </foxy-internal-button>
              `
            : ''}
        </div>
        <p class="text-s text-secondary" data-testid="images-note" ?hidden=${!note}>${note}</p>
      </div>
      <!-- The title is drawn above, so Reorder can sit on its line. -->
      <foxy-internal-summary-control
        infer=""
        data-testid="images"
        .label=${''}
        .helperText=${''}
        @dragover=${(evt: DragEvent) => {
          if (this.__dragFrom === null) return;
          evt.preventDefault();
          this.__dragOver = this.__slotAt(evt.clientY, images.length);
        }}
        @drop=${(evt: DragEvent) => {
          if (this.__dragFrom === null) return;
          evt.preventDefault();
          const from = this.__dragFrom;
          const to = this.__slotAt(evt.clientY, images.length);
          this.__endDrag();
          if (from !== to) this.__changeImages(move(images, from, to));
        }}
      >
        ${rows}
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
    const dragging = this.__dragFrom !== null;
    const startDrag = (evt: DragEvent) => {
      if (evt.dataTransfer) {
        // Firefox starts a drag only when it carries data.
        evt.dataTransfer.setData('text/plain', String(index));
        evt.dataTransfer.effectAllowed = 'move';
        const row = (evt.currentTarget as HTMLElement).closest('.pd-image');
        if (row) evt.dataTransfer.setDragImage(row, 16, 16);
      }
      this.__dragFrom = index;
    };
    const moveTo = (to: number) => {
      if (to < 0 || to >= images.length) return;
      this.__changeImages(move(images, index, to));
      this.__focusNext = `[data-testid="image"][data-index="${to}"]`;
    };

    const shift = this.__shiftOf(index);
    // One image has nowhere to move.
    const editing = this.__editMode && !locked && images.length > 1;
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

    if (editing) {
      return html`
        <div
          class="pd-image pd-editing ${dragging ? 'pd-sorting' : ''} ${this.__dragFrom === index
            ? 'pd-dragging'
            : ''}"
          style=${shift ? `transform: translateY(calc(${shift} * (100% + 1px)))` : ''}
          data-testid="image"
          data-index=${index}
          role="button"
          tabindex="0"
          aria-label=${`${image.alt || this.t('no_alt')}. ${this.t('drag')}`}
          title=${this.t('drag')}
          draggable="true"
          @dragstart=${startDrag}
          @dragend=${this.__endDrag}
          @keydown=${(evt: KeyboardEvent) => {
            const step = evt.key === 'ArrowUp' ? -1 : evt.key === 'ArrowDown' ? 1 : 0;
            if (!step) return;
            evt.preventDefault();
            moveTo(index + step);
          }}
        >
          <span class="pd-grip" aria-hidden="true">${icon('grip')}</span>
          <div class="pd-open">${content}</div>
        </div>
      `;
    }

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
   * A file kept for a product that isn't created yet: its local preview and its
   * name. Delete sits behind it until the save that uploads it starts.
   */
  private __renderQueued(queued: QueuedImage, locked: boolean) {
    const form = this.nucleon as ProductForm;
    const saving = form.in('busy');
    const row = this.__renderPending(
      { name: queued.file.name, preview: queued.preview, uploading: saving },
      saving ? 'uploading' : 'upload_on_save',
      'image-queued'
    );
    if (saving || locked) return row;

    return html`
      <foxy-swipe-actions class="pd-swipe" data-testid="image-queued-swipe">
        ${row}
        <foxy-internal-button
          slot="action"
          theme="primary error"
          class="h-full rounded-none"
          data-testid="image-queued-remove"
          @click=${() => form.unqueueImage(queued.id)}
        >
          ${this.t('delete')}
        </foxy-internal-button>
      </foxy-swipe-actions>
    `;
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
    // Down to one image, reordering ends, so a second image doesn't come back to it.
    if (this.__editMode && this.__images.length < 2) this.__setEditMode(false);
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

  /** Turns editing on or off; off, a drag in progress is dropped. */
  private __setEditMode(on: boolean) {
    this.__editMode = on;
    if (!on) this.__endDrag();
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
   * How many rows a row slides while an image is dragged: the dragged one to where it
   * would land, and the ones between one row the other way.
   */
  private __shiftOf(index: number): number {
    const from = this.__dragFrom;
    const over = this.__dragOver;
    if (from === null || over === null) return 0;
    if (index === from) return over - from;
    if (from < index && index <= over) return -1;
    if (over <= index && index < from) return 1;
    return 0;
  }

  /**
   * The position an image dropped at `clientY` would take. Reads the rows where they sit
   * before sliding, so a row sliding under the pointer doesn't change the answer.
   */
  // ponytail: assumes rows of one height (one line of alt text); measure each row if that changes.
  private __slotAt(clientY: number, count: number): number {
    const first = this.renderRoot.querySelector<HTMLElement>('[data-testid="image"]');
    if (!first || count === 0) return 0;
    const step = first.offsetHeight + 1; // The summary's rows are 1px apart.
    // The slide as it is drawn now, part way through its transition or not.
    const slide = new DOMMatrix(getComputedStyle(first).transform).m42;
    const top = first.getBoundingClientRect().top - slide;
    return Math.min(count - 1, Math.max(0, Math.floor((clientY - top) / step)));
  }

  private __endDrag() {
    this.__dragFrom = null;
    this.__dragOver = null;
  }

  private get __images(): ProductDefinitionImage[] {
    if (this.getImages) return this.getImages();
    const form = this.nucleon as ProductForm | null;
    return form?.form.definition?.images ?? [];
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
