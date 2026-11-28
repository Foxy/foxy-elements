import type { Data, PendingCombination, ProductOption } from '../types';
import type { Combination } from '../catalog';

import { combinationKey } from '../catalog';

/** The active variants of a product that has any, with the options they were loaded for. */
export type LoadedVariants = { options: ProductOption[]; list: Data[] };

/** The combination with each value as the options declare it, or `null` if one isn't theirs. */
export function declaredCombination(
  options: ProductOption[],
  values: Combination
): Combination | null {
  if (!options.length || Object.keys(values).some(name => !options.some(o => o.name === name))) {
    return null;
  }

  const declared: Combination = {};
  for (const option of options) {
    const wanted = values[option.name]?.toLowerCase();
    const found = option.values.find(v => v.value.toLowerCase() === wanted);
    if (!found) return null;
    declared[option.name] = found.value;
  }

  return declared;
}

/**
 * The combinations to make again because of how the options were edited: for each variant,
 * one per value of an option added to the saved ones, and one under the new value of a value
 * renamed at the same position. Each carries the fields its variant sets. A variant in
 * `marked` goes, and isn't made again. `sources`, when given, gets the keys each variant
 * grows into.
 */
export function remadeCombinations(
  variants: LoadedVariants | null,
  edited: ProductOption[],
  marked: readonly string[],
  sources?: Map<Data, string[]>
): PendingCombination[] {
  const saved = variants?.options ?? [];
  const list = variants?.list ?? [];
  // An option taken away deletes every variant, and none is re-made.
  if (!list.length || saved.some(s => !edited.some(e => e.name === s.name))) return [];

  const remade = new Map<string, PendingCombination>();
  const added = edited.some(e => !saved.some(s => s.name === e.name));

  for (const variant of list) {
    if (marked.includes(variant._links.self.href)) continue;

    let combinations: Combination[] = [{}];
    let changed = added;
    let gone = false;

    for (const option of edited) {
      const was = saved.find(s => s.name === option.name);
      if (!was) {
        combinations = combinations.flatMap(c =>
          option.values.map(v => ({ ...c, [option.name]: v.value }))
        );
        continue;
      }

      const old = variant.option_values?.[option.name]?.toLowerCase();
      let value = option.values.find(v => v.value.toLowerCase() === old);

      if (!value) {
        // Another value in the old one's place, which the option didn't have, is a rename.
        const renamed = option.values[was.values.findIndex(v => v.value.toLowerCase() === old)];
        const isNew = !was.values.some(v => v.value.toLowerCase() === renamed?.value.toLowerCase());
        if (renamed && isNew) [value, changed] = [renamed, true];
      }

      if (!value) {
        gone = true;
        break;
      }

      combinations = combinations.map(c => ({ ...c, [option.name]: value!.value }));
    }

    if (gone || !changed) continue;

    const carry: Record<string, unknown> = {};
    for (const key of ['price', 'weight', 'name', 'description', 'images'] as const) {
      const own = variant.definition?.[key];
      const empty =
        own === undefined || own === null || own === '' || (Array.isArray(own) && !own.length);
      if (!empty) carry[key] = own;
    }
    if (variant.hidden) carry.hidden = true;

    for (const values of combinations) {
      const key = combinationKey(values);
      sources?.set(variant, [...(sources.get(variant) ?? []), key]);
      if (remade.has(key)) continue;
      remade.set(key, {
        values,
        ...(Object.keys(carry).length ? { carry: carry as PendingCombination['carry'] } : {}),
        remade: true,
      });
    }
  }

  return [...remade.values()];
}

/** The variants that use an option or a value the edited options no longer have. */
export function lostVariants(variants: LoadedVariants | null, edited: ProductOption[]): Data[] {
  const saved = variants?.options ?? [];
  if (!variants?.list.length || !saved.length) return [];

  return variants.list.filter(variant =>
    saved.some(option => {
      const value = variant.option_values?.[option.name]?.toLowerCase();
      if (value === undefined) return false;
      const kept = edited.find(o => o.name === option.name);
      return !kept?.values.some(v => v.value.toLowerCase() === value);
    })
  );
}

/** Whether the edited options add one to a product with variants. */
export function addsOption(variants: LoadedVariants | null, edited: ProductOption[]): boolean {
  const saved = variants?.options ?? [];
  if (!variants?.list.length) return false;
  return edited.some(e => !saved.some(s => s.name === e.name));
}

/**
 * The variants a save deletes: those the merchant marked, those using an option or a value
 * the edited options no longer have, and all of them when an option is added, since that
 * re-makes every variant.
 */
export function variantsToDelete(
  variants: LoadedVariants | null,
  edited: ProductOption[],
  marked: readonly string[]
): Data[] {
  const list = variants?.list ?? [];
  if (!list.length) return [];

  const lost = lostVariants(variants, edited);
  const adding = addsOption(variants, edited);

  return list.filter(
    variant => adding || lost.includes(variant) || marked.includes(variant._links.self.href)
  );
}
