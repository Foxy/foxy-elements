import { HandleResult, Router } from 'service-worker-router';
import { createRouter as createBaseRouter } from '../router/createRouter';
import { createCreateUploadUrlHandler } from './createCreateUploadUrlHandler';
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
  router.post('/:prefix/products/:id/create_upload_url', createCreateUploadUrlHandler(dataset));
  return createBaseRouter({ dataset, defaults, links, router });
}
