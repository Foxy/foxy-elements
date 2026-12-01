import type { TemplateResult } from 'lit-html';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { ConfigurableMixin } from '../../../mixins/configurable';
import { TwoLineCard } from '../CustomFieldCard/TwoLineCard';
import { collectionDepth } from '../ProductList/listing';
import { html } from 'lit-html';

const NS = 'product-collection-card';
const Base = ConfigurableMixin(TranslatableMixin(TwoLineCard, NS));

/**
 * Card element for a product collection (`fx:product_collection`): its name,
 * indented by how deep it sits in the tree, with its path below.
 *
 * @element foxy-product-collection-card
 * @since 1.62.0
 */
export class ProductCollectionCard extends Base<Data> {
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

    return html`
      <div class="flex items-center gap-s text-body text-m font-lumo leading-xs">
        <div
          class="flex-1 min-w-0"
          data-testid="tree"
          data-depth=${depth}
          style="margin-left: ${depth * 1.25}rem"
        >
          <div class="font-medium truncate" data-testid="title">
            ${depth
              ? html`<span class="text-tertiary" aria-hidden="true">↳ </span>`
              : ''}${data.name}
          </div>
          <div class="text-secondary truncate text-s" data-testid="subtitle">${path}</div>
        </div>
        ${data.image
          ? html`
              <img
                class="h-s w-s object-cover rounded-s bg-contrast-20 flex-shrink-0 shadow-xs"
                src=${data.image}
                alt=""
                data-testid="thumbnail"
                @error=${(evt: Event) => ((evt.currentTarget as HTMLElement).hidden = true)}
              />
            `
          : ''}
      </div>
    `;
  }
}
