import { ImageTooLargeError, MAX_IMAGE_BYTES } from '../catalog';

type Upload = {
  upload_url: string;
  upload_fields: Record<string, string>;
  max_bytes?: number;
  image_url: string;
};

/**
 * Uploads an image through a product's `fx:create_upload_url` link and returns its permanent
 * URL. `fetchApi` asks the API for a signed form, which the file then goes to. Rejects with
 * `ImageTooLargeError` for a file over the size limit.
 */
export async function uploadImage(
  fetchApi: <T>(href: string, init: RequestInit) => Promise<T>,
  createUploadUrl: string,
  file: File
): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) throw new ImageTooLargeError();

  let upload: Upload;
  try {
    upload = await fetchApi<Upload>(createUploadUrl, {
      method: 'POST',
      body: JSON.stringify({ type: file.type, size: file.size }),
    });
  } catch (err) {
    throw err instanceof Response && err.status === 413 ? new ImageTooLargeError() : err;
  }

  if (typeof upload.max_bytes === 'number' && file.size > upload.max_bytes) {
    throw new ImageTooLargeError();
  }

  // A signed form for storage: plain fetch, since API credentials mustn't go there.
  // Storage reads the fields in order and takes none after the file.
  const body = new FormData();
  for (const [name, value] of Object.entries(upload.upload_fields)) body.append(name, value);
  body.append('file', file);
  const response = await fetch(upload.upload_url, { method: 'POST', body });
  if (!response.ok) throw new Error(`Image upload failed with ${response.status}.`);

  return upload.image_url;
}
