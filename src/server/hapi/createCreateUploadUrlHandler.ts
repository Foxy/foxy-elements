import type { Dataset } from '../router/types';
import type { HandlerContext } from 'service-worker-router';

/**
 * `POST /products/{id}/create_upload_url`, an image upload. Storage is the virtual empty route,
 * which takes the form, waits 3s and keeps nothing, so the image shown is a placeholder rather
 * than the file picked.
 */
export function createCreateUploadUrlHandler(
  dataset: Dataset
): (context: HandlerContext) => Promise<Response> {
  return async ({ params }: HandlerContext): Promise<Response> => {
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
  };
}
