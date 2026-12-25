import { html } from 'hono/html';
import type { publicMetadata } from '../../shared/public-metadata';

export function publicHead(response: Response, metadata: NonNullable<ReturnType<typeof publicMetadata>>) {
  // The asset validator describes the shared shell, not the route-specific HTML.
  const result = new Response(response.body, response);
  for (const key of ['etag', 'last-modified', 'content-length']) result.headers.delete(key);
  result.headers.set('Cache-Control', 'no-store');
  return new HTMLRewriter().on('title', {
    element(element) {
      element.setInnerContent(metadata.title);
      element.after(String(html`<link rel="canonical" href="${metadata.url}"/>`), { html: true });
      for (const [property, content] of Object.entries(metadata.property)) {
        element.after(String(html`<meta property="${property}" content="${content}"/>`), { html: true });
      }
      for (const [name, content] of Object.entries(metadata.name)) {
        element.after(String(html`<meta name="${name}" content="${content}"/>`), { html: true });
      }
    },
  }).transform(result);
}
