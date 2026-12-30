import type { TemplateResult } from 'lit-html';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { html } from 'lit-html';

const NS = 'admin-product-tag-card';
const Base = TranslatableMixin(InternalCard, NS);

/**
 * Minimal card displaying a product tag as `#tag`, in a card title's text.
 *
 * @element foxy-admin-product-tag-card
 * @since 1.62.0
 */
export class AdminProductTagCard extends Base<Data> {
  renderBody(): TemplateResult {
    // A tag saved with its # keeps just the one.
    const tag = this.data?.tag.replace(/^#/, '');

    return html`
      <div class="font-medium truncate text-body text-m leading-xs" data-testid="tag">
        ${tag ? `#${tag}` : ''}&ZeroWidthSpace;
      </div>
    `;
  }
}
