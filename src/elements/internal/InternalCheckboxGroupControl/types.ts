export type Option = (
  | {
      /** I18n label key for the checkbox. */
      label: string;
    }
  | {
      /** Translated label text. */
      rawLabel: string;
    }
) & {
  /** Checkbox value. */
  value: string;
};
