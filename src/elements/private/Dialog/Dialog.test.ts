import { TemplateResult, html } from 'lit-html';
import { expect, fixture, oneEvent } from '@open-wc/testing';

import { Dialog } from './Dialog';
import { DialogHideEvent } from './DialogHideEvent';
import { DialogWindow } from './DialogWindow';

class TestDialog extends Dialog {
  render(): TemplateResult {
    return super.render(() => html`<div data-testid="content"></div>`);
  }
}

customElements.define('test-dialog', TestDialog);

describe('Dialog', () => {
  it('renders hidden with defaults', async () => {
    const template = html`<test-dialog></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);

    expect(dialog).to.have.property('closable', false);
    expect(dialog).to.have.property('editable', false);
    expect(dialog).to.have.property('header', '');
    expect(dialog).to.have.property('alert', false);
    expect(dialog).to.have.property('lang', '');
    expect(dialog).to.have.property('open', false);
    expect(dialog).to.have.property('ns', '');

    const outlet = document.querySelector(TestDialog.dialogWindowsHost);
    const window = TestDialog.dialogWindows.get(dialog) as DialogWindow;

    expect(window).to.have.property('parentElement', outlet);
    expect(dialog).to.have.property('renderRoot', window?.shadowRoot);
    expect(dialog.renderRoot.querySelector('[data-testid="content"]')).not.to.exist;
  });

  it('can be opened with element.show()', async () => {
    const template = html`<test-dialog></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);

    await dialog.show();

    expect(dialog).to.have.property('open', true);
    expect(dialog.renderRoot.querySelector('[data-testid="content"]')).to.exist;
  });

  it('can be opened with element.open = true', async () => {
    const template = html`<test-dialog></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);

    dialog.open = true;
    await oneEvent(dialog, 'show');

    expect(dialog).to.have.property('open', true);
    expect(dialog.renderRoot.querySelector('[data-testid="content"]')).to.exist;
  });

  it('once opened, can be hidden with element.hide()', async () => {
    const template = html`<test-dialog></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);

    await dialog.show();
    await dialog.hide();
    await dialog.requestUpdate();

    expect(dialog).to.have.property('open', false);
    expect(dialog.renderRoot.querySelector('[data-testid="content"]')).not.to.exist;
  });

  it('once opened, can be hidden with element.open = false', async () => {
    const template = html`<test-dialog></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);

    dialog.open = true;
    await oneEvent(dialog, 'show');

    dialog.open = false;
    await oneEvent(dialog, 'hide');
    await dialog.requestUpdate();

    expect(dialog).to.have.property('open', false);
    expect(dialog.renderRoot.querySelector('[data-testid="content"]')).not.to.exist;
  });

  it('once opened, can be hidden with ESC when closable === true', async () => {
    const template = html`<test-dialog closable></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);

    await dialog.show();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await oneEvent(dialog, 'hide');
    await dialog.requestUpdate();

    expect(dialog).to.have.property('open', false);
    expect(dialog.renderRoot.querySelector('[data-testid="content"]')).not.to.exist;
  });

  it('renders close button with element.closable === true', async () => {
    const template = html`<test-dialog closable></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);
    const root = dialog.renderRoot;

    await dialog.show();
    (root.querySelector('#close-button') as HTMLButtonElement).click();
    const hideEvent = (await oneEvent(dialog, 'hide')) as DialogHideEvent;

    expect(hideEvent.detail).to.have.property('cancelled', false);
    expect(dialog).to.have.property('open', false);
  });

  it('renders save button with element.editable === true', async () => {
    const template = html`<test-dialog editable></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);
    const root = dialog.renderRoot;

    await dialog.show();
    (root.querySelector('[data-testid="save-button"]') as HTMLButtonElement).click();
    const hideEvent = (await oneEvent(dialog, 'hide')) as DialogHideEvent;

    expect(hideEvent.detail).to.have.property('cancelled', false);
    expect(dialog).to.have.property('open', false);
  });

  it('allows i18n customizations', async () => {
    const template = html`<test-dialog header="foo" lang="it" ns="bar"></test-dialog>`;
    const dialog = await fixture<TestDialog>(template);
    const root = dialog.renderRoot;

    await dialog.show();

    root.querySelectorAll('foxy-i18n').forEach(i18nElement => {
      expect(i18nElement).to.have.attribute('lang', 'it');
      expect(i18nElement).to.have.attribute('ns', 'bar');
    });

    expect(root.querySelector('foxy-i18n[key="foo"]')).to.exist;
  });

  it('gives its window the store theme of the element that holds it', async () => {
    const holder = await fixture<HTMLDivElement>(html`
      <div store-theme style="--lumo-primary-color: rgb(18, 52, 86); color: rgb(1, 2, 3)">
        <test-dialog></test-dialog>
      </div>
    `);
    const dialog = holder.querySelector('test-dialog') as TestDialog;
    const window = TestDialog.dialogWindows.get(dialog) as DialogWindow;

    await dialog.show();

    expect(window).to.have.attribute('store-theme');
    expect(window.style.getPropertyValue('--lumo-primary-color').trim()).to.equal(
      'rgb(18, 52, 86)'
    );
    expect(window.style.getPropertyValue('color')).to.equal('');
  });

  it('finds the store theme across a shadow root', async () => {
    const holder = await fixture<HTMLDivElement>(html`
      <div store-theme style="--lumo-base-color: rgb(250, 240, 230)"></div>
    `);
    const dialog = document.createElement('test-dialog') as TestDialog;
    holder.attachShadow({ mode: 'open' }).append(dialog);
    const window = TestDialog.dialogWindows.get(dialog) as DialogWindow;

    await dialog.show();

    expect(window).to.have.attribute('store-theme');
    expect(window.style.getPropertyValue('--lumo-base-color').trim()).to.equal(
      'rgb(250, 240, 230)'
    );
  });

  it('keeps the window plain when nothing around it has the store theme', async () => {
    const holder = await fixture<HTMLDivElement>(html`
      <div style="--lumo-primary-color: rgb(18, 52, 86)"><test-dialog></test-dialog></div>
    `);
    const dialog = holder.querySelector('test-dialog') as TestDialog;
    const window = TestDialog.dialogWindows.get(dialog) as DialogWindow;

    await dialog.show();

    expect(window).not.to.have.attribute('store-theme');
    expect(window.style.getPropertyValue('--lumo-primary-color')).to.equal('');
  });

  it('drops the store theme from its window once the holder stops using it', async () => {
    const holder = await fixture<HTMLDivElement>(html`
      <div store-theme style="--lumo-primary-color: rgb(18, 52, 86)">
        <test-dialog></test-dialog>
      </div>
    `);
    const dialog = holder.querySelector('test-dialog') as TestDialog;
    const window = TestDialog.dialogWindows.get(dialog) as DialogWindow;

    await dialog.show();
    await dialog.hide();
    holder.removeAttribute('store-theme');
    await dialog.show();

    expect(window).not.to.have.attribute('store-theme');
    expect(window.style.getPropertyValue('--lumo-primary-color')).to.equal('');
  });
});
