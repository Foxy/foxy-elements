import { Router } from 'service-worker-router';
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
