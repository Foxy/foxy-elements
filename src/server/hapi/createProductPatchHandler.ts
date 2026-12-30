import type { Dataset } from '../router/types';
import type { HandlerContext, Router } from 'service-worker-router';
import { createResourcePatchHandler } from '../router/createResourcePatchHandler';

type Option = { name: string; values: { value: string }[] };

const same = (a: unknown, b: unknown) =>
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

const refuse = (message: string) =>
  new Response(JSON.stringify({ _embedded: { 'fx:errors': [{ message }] } }), { status: 400 });

/**
 * `PATCH /products/{id}`, as the hAPI answers it when the options change: removing a value
 * deletes the active variants that use it, removing an option deletes every variant, and
 * adding an option while active variants exist is refused. Anything else goes to the base handler.
 */
export function createProductPatchHandler(
  router: Router,
  dataset: Dataset
): (context: HandlerContext) => Promise<Response> {
  const patch = createResourcePatchHandler(router, dataset);

  return async (context: HandlerContext): Promise<Response> => {
    const { request, params } = context;
    const products = dataset.products;
    const parent = products.find(product => product.id == params.id);
    const body =
      (await request
        ?.clone()
        .json()
        .catch(() => ({}))) ?? {};
    const next = body.definition?.options as Option[] | undefined;

    let deleted: typeof products = [];
    let remaining = 0;

    if (parent && next) {
      const previous = ((parent.definition as { options?: Option[] })?.options ?? []) as Option[];
      const active = products.filter(p => p.inherit_from_id === parent.id && !p.deleted_at);

      if (active.length && next.some(o => !previous.some(p => same(p.name, o.name)))) {
        return refuse('Options can not be added while the product has variants.');
      }

      const removedOption = previous.some(p => !next.some(o => same(p.name, o.name)));
      deleted = active.filter(variant => {
        if (removedOption) return true;
        const values = (variant.option_values ?? {}) as Record<string, string>;
        return next.some(option => {
          const old = previous.find(p => same(p.name, option.name));
          const key = Object.keys(values).find(name => same(name, option.name));
          return (
            old &&
            key !== undefined &&
            !option.values.some(v => same(v.value, values[key])) &&
            old.values.some(v => same(v.value, values[key]))
          );
        });
      });

      remaining = active.length - deleted.length;
    }

    // The variants go only once the base handler has accepted the change.
    const response = await patch({ ...context, params: { ...params, collection: 'products' } });

    if (parent && response.ok && deleted.length) {
      const now = new Date().toISOString();
      deleted.forEach(variant => (variant.deleted_at = now));
      parent.variant_count = remaining;
    }

    return response;
  };
}
