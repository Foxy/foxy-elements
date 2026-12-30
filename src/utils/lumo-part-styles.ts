import { css } from 'lit-element';

/**
 * The host stands on a backdrop that is transparent until a theme sets one. The corners
 * default to square because a page may paint the host itself, and rounding it would change
 * that.
 */
export const backdropStyles = css`
  :host {
    background-color: var(--lumo-backdrop-background, transparent);
    border-radius: var(--lumo-backdrop-border-radius, 0);
    padding: var(--lumo-backdrop-padding, 0);
  }
`;

/** A bordered, rounded box. Each default is what the box looked like before it had tokens. */
export const cardStyles = css`
  .lumo-card {
    border: var(--lumo-card-border, 1px solid var(--lumo-contrast-10pct, hsla(214, 57%, 24%, 0.1)));
    border-radius: var(--lumo-card-border-radius, var(--lumo-border-radius-l, 0.75em));
    background-color: var(--lumo-card-background, transparent);
    box-shadow: var(--lumo-card-box-shadow, none);
  }
`;
