import { HandleResult, Router } from 'service-worker-router';
import { createRouter as createBaseRouter } from '../router/createRouter';
import { createGenerateVariantsHandler } from './createGenerateVariantsHandler';
import { createProductPatchHandler } from './createProductPatchHandler';
import { createDataset } from './createDataset';
import { defaults } from './defaults';
import { links } from './links';

export function createRouter(): Router {
  const dataset = createDataset();
  const router = new Router();
  // Before the base routes, whose collection POST would otherwise take it.
  router.post(
    '/:prefix/products/:id/generate_variants',
    createGenerateVariantsHandler(router, dataset, defaults)
  );
  router.patch('/:prefix/products/:id', createProductPatchHandler(router, dataset));
  // A store's own collections, such as /stores/0/item_categories, are the top-level
  // ones with that store's id.
  router.get('/:prefix/stores/:id/:collection', async ({ params, url }) => {
    const target = new URL(`/${params.prefix}/${params.collection}${url.search}`, url);
    target.searchParams.set('store_id', params.id);
    const result = router.handleRequest(new Request(target.toString())) as HandleResult;
    return result.handlerPromise;
  });
  // An image upload. Storage is the virtual empty route, which takes the form, waits 3s and
  // keeps nothing, so the image shown is a placeholder rather than the file picked.
  router.post('/:prefix/products/:id/create_upload_url', async ({ params }) => {
    if (!dataset.products.some(product => product.id == params.id)) {
      return new Response('Not found', { status: 404 });
    }
    const key = `products/${params.id}/${Date.now().toString(36)}`;
    const body = {
      // Slow on purpose, so the rows of files being uploaded can be seen.
      upload_url: 'https://demo.api/virtual/empty?status=204&delay=3000',
      upload_fields: { key },
      max_bytes: 10 * 1024 * 1024,
      image_url: `https://picsum.photos/seed/${encodeURIComponent(key)}/400`,
    };
    return new Response(JSON.stringify(body));
  });
  return createBaseRouter({ dataset, defaults, links, router });
}
