import type { TemplateResult } from 'lit-html';

import { html, svg } from 'lit-html';

/**
 * A (?) icon with `id="help"` that shows `text` in a tooltip on hover, as the
 * switch control's. The element rendering it imports `vcf-tooltip`.
 */
export function renderHelpTooltip(text: string): TemplateResult {
  return html`
    <div
      class="transition-colors text-tertiary flex-shrink-0 cursor-pointer hover-text-body"
      id="help"
    >
      ${svg`<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" style="width: calc(1em * var(--lumo-line-height-xs)); height: calc(1em * var(--lumo-line-height-xs)); margin-right: -0.12em"><path stroke-linecap="round" stroke-linejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z" /></svg>`}
    </div>
    <vcf-tooltip
      for="help"
      style="--lumo-base-color: black; max-width: 30rem"
      class="mt-s"
      theme="light"
      position="bottom"
    >
      <span class="text-s" style="color: white">${text}</span>
    </vcf-tooltip>
  `;
}

/** Whether a click went through the (?) icon, which shouldn't act on the control. */
export function isHelpClick(evt: Event): boolean {
  return evt.composedPath().some(el => (el as HTMLElement).id === 'help');
}
