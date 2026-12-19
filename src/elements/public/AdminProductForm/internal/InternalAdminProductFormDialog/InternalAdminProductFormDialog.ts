import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { NucleonElement } from '../../../NucleonElement/NucleonElement';

import { BooleanSelector } from '@foxy.io/sdk/core';
import { rowStyles } from '../styles';
import { Dialog } from '../../../../private/Dialog/Dialog';
import { html } from 'lit-element';

/**
 * The shared dialog, with what `content` returns in its body and the product
 * form's row styles, such as an option's editor. The dialog draws outside the
 * form, so the controls in it find the form through `nucleon`, which it hands
 * to the window it draws in. Set `header`, `closable`, `editable`, `alert` and
 * `wide` as on any dialog.
 *
 * @element foxy-internal-admin-product-form-dialog
 */
export class InternalAdminProductFormDialog extends Dialog {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      content: { attribute: false },
      beforeSave: { attribute: false },
      nucleon: { attribute: false },
      saveDisabled: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [super.styles, rowStyles];
  }

  /** Renders the panel's body. */
  content: (() => TemplateResult) | null = null;

  /** Asked before Save closes the dialog: false keeps it open, such as to show what is wrong. */
  beforeSave: (() => boolean) | null = null;

  /** The form the controls in the panel belong to. */
  nucleon: NucleonElement<any> | null = null;

  /** Disables Save. The dialog's own disabled controls are replaced whenever the form updates. */
  saveDisabled = false;

  get disabledSelector(): BooleanSelector {
    const selector = super.disabledSelector;
    if (!this.saveDisabled || selector.matches('save-button', true)) return selector;
    return new BooleanSelector(`${selector.toString()} save-button`);
  }

  render(): TemplateResult {
    return super.render(() => this.content?.() ?? html``);
  }

  /** Opens the dialog, unless it's open. Focus returns to `opener` when it closes. */
  async showOnce(opener?: EventTarget | null): Promise<void> {
    if (!this.open) await this.show((opener as HTMLElement | null) ?? undefined);
  }

  async save(): Promise<void> {
    if (this.beforeSave && !this.beforeSave()) return;
    await super.save();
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
