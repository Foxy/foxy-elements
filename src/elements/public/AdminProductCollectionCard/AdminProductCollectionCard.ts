import type { PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { ConfigurableMixin } from '../../../mixins/configurable';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { collectionDepth } from '../AdminProductForm/listing';
import { html } from 'lit-html';

const NS = 'admin-product-collection-card';
const Base = ConfigurableMixin(TranslatableMixin(InternalCard, NS));

/**
 * Card element for a product collection (`fx:product_collection`): its name,
 * with its path below and its image on the right. Set `indent` to indent it by
 * how deep it sits in the tree.
 *
 * @element foxy-admin-product-collection-card
 * @since 1.62.0
 */
export class AdminProductCollectionCard extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      indent: { type: Boolean },
      __failedImage: { attribute: false },
    };
  }

  /**
   * Indents the collection by how deep it sits in the tree, with a line on the left of a
   * nested one, and shows its slug instead of its full path.
   */
  indent = false;

  /** The image URL that failed to load, which the card leaves out. */
  private __failedImage: string | null = null;

  renderBody(): TemplateResult {
    const data = this.data;
    // Empty lines as tall as a collection's, so the spinner's states have room.
    if (!data) {
      return html`
        <div class="text-m font-lumo leading-xs" aria-hidden="true">
          <div>&ZeroWidthSpace;</div>
          <div class="text-s">&ZeroWidthSpace;</div>
        </div>
      `;
    }

    const path = data.path || `/${data.slug}`;
    const depth = collectionDepth(path);
    // Indented, a nested collection has a line on its left, right below where its parent's
    // text starts, and its text is as far from the line as the list's rows are padded.
    const line = this.indent && depth > 0;
    const step = 'calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)';

    return html`
      <div class="flex items-center gap-s text-body text-m font-lumo leading-xs">
        <div
          class="flex-1 min-w-0 ${line ? 'border-l border-dashed border-contrast-20' : ''}"
          data-testid="tree"
          data-depth=${depth}
          style="margin-left: calc(${line ? depth - 1 : 0} * (${step} + 1px)); padding-left: ${line
            ? step
            : '0'}"
        >
          <div class="font-medium truncate" data-testid="title">${data.name}</div>
          <div class="text-secondary truncate text-s" data-testid="subtitle">
            ${this.indent ? `/${data.slug}` : path}
          </div>
        </div>
        ${data.image && data.image !== this.__failedImage
          ? html`
              <img
                class="h-s w-s object-cover rounded-s bg-contrast-20 flex-shrink-0 shadow-xs"
                src=${data.image}
                alt=""
                data-testid="thumbnail"
                @error=${() => (this.__failedImage = data.image)}
              />
            `
          : ''}
      </div>
    `;
  }
}
