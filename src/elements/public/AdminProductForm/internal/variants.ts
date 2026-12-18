import type { Data, PendingCombination, ProductOption } from '../types';
import type { Combination } from '../catalog';

import { allCombinations, combinationKey, findValue, withOption } from '../catalog';

/** Variants of a product, with the saved options they were made from. */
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
    const found = findValue(option.values, values[option.name]);
    if (!found) return null;
    declared[option.name] = found.value;
  }

  return declared;
}

/**
 * The combinations to make again because of how the options were edited: for each variant,
 * one per value of an option added to the saved ones, and one under the new value of a value
 * renamed at the same position. Each carries the fields its variant sets. `sources`, when
 * given, gets the keys each variant grows into.
 */
export function remadeCombinations(
  variants: LoadedVariants | null,
  edited: ProductOption[],
  sources?: Map<Data, string[]>
): PendingCombination[] {
  const saved = variants?.options ?? [];
  const list = variants?.list ?? [];
  // An option taken away deletes every variant, and none is re-made.
  if (!list.length || saved.some(s => !edited.some(e => e.name === s.name))) return [];

  const remade = new Map<string, PendingCombination>();
  const added = addsOption(variants, edited);

  for (const variant of list) {
    let combinations: Combination[] = [{}];
    let changed = added;
    let gone = false;

    for (const option of edited) {
      const was = saved.find(s => s.name === option.name);
      if (!was) {
        combinations = withOption(combinations, option);
        continue;
      }

      const old = variant.option_values?.[option.name]?.toLowerCase();
      let value = findValue(option.values, old);

      if (!value) {
        // Another value in the old one's place, which the option didn't have, is a rename.
        const renamed = option.values[was.values.findIndex(v => v.value.toLowerCase() === old)];
        const isNew = !findValue(was.values, renamed?.value);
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
      return !findValue(kept?.values, value);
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
 * The variants a save deletes: those using an option or a value the edited options no longer
 * have, and all of them when an option is added, since that re-makes every variant.
 */
export function variantsToDelete(variants: LoadedVariants | null, edited: ProductOption[]): Data[] {
  const list = variants?.list ?? [];
  if (!list.length) return [];
  if (addsOption(variants, edited)) return list;
  const lost = lostVariants(variants, edited);
  return list.filter(variant => lost.includes(variant));
}

/**
 * The saved options with each renamed value under its new name, so a rename, whose variants are
 * re-made instead, doesn't count as a new value. A rename is another value in the old one's place
 * that the option didn't have.
 */
export function withRenames(saved: ProductOption[], edited: ProductOption[]): ProductOption[] {
  return saved.map(was => {
    const option = edited.find(e => e.name === was.name);
    if (!option) return was;
    const values = was.values.map((value, index) => {
      if (findValue(option.values, value.value)) return value;
      const renamed = option.values[index];
      return renamed && !findValue(was.values, renamed.value) ? renamed : value;
    });
    return { ...was, values };
  });
}

/**
 * The combinations of `edited` that use a value `saved` doesn't have, among options both have;
 * every one when nothing is saved. Builds only those, as many as `newCombinationCount` counts.
 */
export function newCombinations(saved: ProductOption[], edited: ProductOption[]): Combination[] {
  const named = edited.map(o => ({ ...o, values: o.values.filter(v => v.value.trim()) }));
  if (!saved.length) return allCombinations(named);

  const split = named.map(option => {
    const before = saved.find(o => o.name === option.name);
    const isOld = (value: string) => !before || !!findValue(before.values, value);
    return {
      option,
      old: option.values.filter(v => isOld(v.value)),
      fresh: option.values.filter(v => !isOld(v.value)),
    };
  });

  // Grouped by the first option with a new value, so none is built twice.
  return split.flatMap(({ fresh }, index) => {
    if (!fresh.length) return [];
    const options = split.map((part, at) => ({
      ...part.option,
      values: at < index ? part.old : at === index ? fresh : part.option.values,
    }));
    return allCombinations(options);
  });
}

/** Whether a combination key names one value of each of the options, as they are now. */
export function isDeclaredKey(options: ProductOption[], key: string): boolean {
  const pairs = key ? key.split('&').map(pair => pair.split('=').map(decodeURIComponent)) : [];
  if (!options.length || pairs.length !== options.length) return false;
  return pairs.every(([name, value]) => {
    const option = options.find(o => o.name.toLowerCase() === name);
    return !!option && !!findValue(option.values, value);
  });
}
