import type { Data, ProductDefinition, ProductModifier } from '../types';
import type { DescriptionPreview } from './InternalProductFormDescriptionPreviewControl/InternalProductFormDescriptionPreviewControl';

import { isRemoval, mergeModifiers } from '../catalog';

/** Fields the API replaces as one when a product sets any of them. */
const PRICING_GROUP = ['price', 'list_price', 'prices', 'list_prices'];

/**
 * What a product inherits from `parent`, its parent or template: the compiled definition, or
 * its own definition when the parent comes without the compiled one, as options do.
 */
export function inheritedDefinition(parent: Data | null): ProductDefinition | undefined {
  return (parent?.compiled_definition ?? parent?.definition) as ProductDefinition | undefined;
}

/** The modifiers a product inherits from `parent`, its parent or template. */
export function inheritedModifiers(parent: Data | null): ProductModifier[] {
  if (!parent) return [];
  const modifiers = parent.compiled_definition?.modifiers ?? parent.definition?.modifiers ?? [];
  return modifiers.filter(m => !isRemoval(m)) as ProductModifier[];
}

/** The modifiers the storefront offers for a saved product: compiled, or merged by hand. */
export function savedModifiers(data: Data | null, parent: Data | null): ProductModifier[] {
  if (!data) return [];
  return (data.compiled_definition?.modifiers?.filter(m => !isRemoval(m)) ??
    mergeModifiers(
      inheritedModifiers(parent),
      data.definition?.modifiers ?? []
    )) as ProductModifier[];
}

/** Whether the product sets any of the pricing group. */
export function ownsPricing(own: ProductDefinition | undefined): boolean {
  const fields = (own ?? {}) as Record<string, unknown>;
  return PRICING_GROUP.some(key => fields[key] !== undefined && fields[key] !== null);
}

/**
 * What an empty list price shows: the inherited one while the product sets none of the
 * pricing group, which would replace it, else the price, its own or inherited.
 */
export function listPricePlaceholder(
  own: ProductDefinition | undefined,
  inherited: ProductDefinition | undefined
): string | undefined {
  const value =
    (ownsPricing(own) ? undefined : inherited?.list_price) ?? own?.price ?? inherited?.price;
  return value === undefined || value === null ? undefined : String(value);
}

/**
 * `own` without what overrides the definition it inherits from `parent`, or null when nothing
 * does. A field the parent has goes, the pricing group as one, as the API replaces it; so do
 * changes and removals of inherited modifiers. What the product adds (fields and modifiers
 * the parent doesn't have) stays.
 */
export function resetDefinition(
  parent: Data | null,
  own: ProductDefinition | undefined
): ProductDefinition | null {
  const inherited = inheritedDefinition(parent);
  if (!parent || !inherited) return null;
  const has = (key: string) => inherited[key as keyof ProductDefinition] !== undefined;
  const pricingInherited = PRICING_GROUP.some(has);
  const inheritedNames = new Set(inheritedModifiers(parent).map(modifier => modifier.name));
  const kept: Record<string, unknown> = {};
  let changed = false;

  for (const [key, value] of Object.entries((own ?? {}) as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    if (key === 'modifiers' && Array.isArray(value)) {
      const additions = (value as (ProductModifier | { name: string; remove: true })[]).filter(
        modifier => !isRemoval(modifier) && !inheritedNames.has(modifier.name)
      );
      if (additions.length !== value.length) changed = true;
      if (additions.length) kept.modifiers = additions;
    } else if (PRICING_GROUP.includes(key) ? pricingInherited : has(key)) {
      changed = true;
    } else {
      kept[key] = value;
    }
  }

  return changed ? (kept as ProductDefinition) : null;
}

/**
 * The item category a product without one of its own takes, and where from. A category
 * compiled in that neither the product nor what it inherits from sets comes from its
 * collection.
 */
export function inheritedCategory(
  own: ProductDefinition | undefined,
  parent: Data | null,
  data: Data | null
): { code: string; from: 'template' | 'parent' | 'collection' } | null {
  if (own?.category_code) return null;
  const fromParent = inheritedDefinition(parent)?.category_code;
  if (fromParent) {
    return { code: fromParent, from: parent?.product_type === 'template' ? 'template' : 'parent' };
  }
  const compiled = data?.compiled_definition?.category_code;
  if (compiled && !data?.definition?.category_code) return { code: compiled, from: 'collection' };
  return null;
}

/** What the storefront would show: each field the product leaves empty is inherited. */
export function previewProduct(
  form: Partial<Data>,
  parent: Data | null
): DescriptionPreview['product'] {
  const own = Object.entries(form.definition ?? {}).filter(([, value]) =>
    typeof value === 'string' ? value.trim() !== '' : value !== null && value !== undefined
  );
  return {
    sku: form.sku ?? '',
    product_type: form.product_type ?? 'standalone',
    definition: { ...inheritedDefinition(parent), ...Object.fromEntries(own) },
    is_in_stock: true,
  };
}
