import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { NucleonElement } from '../../../NucleonElement/NucleonElement';

import { dialogStyles, sectionStyles } from '../styles';
import { Dialog } from '../../../../private/Dialog/Dialog';
import { css, html } from 'lit-element';

/**
 * The side panel with the rest of a variant's values: the shared dialog, with
 * Cancel and Done in its header and what `content` returns in its body. The
 * dialog draws outside the form, so the controls in it find the form through
 * `nucleon`, which the panel hands to the window it draws in.
 *
 * @element foxy-internal-product-form-variant-panel
 */
export class InternalProductFormVariantPanel extends Dialog {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      content: { attribute: false },
      nucleon: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      super.styles,
      dialogStyles,
      sectionStyles,
      css`
        /* The dialog pads and scrolls its body already. */
        .pd-panel-body {
          padding: 0;
          overflow: visible;
        }
      `,
    ];
  }

  /** Renders the panel's body. */
  content: (() => TemplateResult) | null = null;

  /** The form the controls in the panel belong to. */
  nucleon: NucleonElement<any> | null = null;

  closable = true;

  editable = true;

  header = 'variants.panel_header';

  render(): TemplateResult {
    return super.render(() => this.content?.() ?? html``);
  }

  updated(changes: Map<keyof this, unknown>): void {
    // Before the controls in the window look for their form, which they do once it updates.
    const window = Dialog.dialogWindows.get(this) as
      | (HTMLElement & { nucleon?: unknown })
      | undefined;
    if (window) window.nucleon = this.nucleon;
    super.updated(changes);
  }
}
