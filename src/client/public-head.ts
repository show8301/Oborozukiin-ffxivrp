import { publicMetadata } from '../shared/public-metadata';

export function syncPublicHead() {
  const metadata = publicMetadata(new URL(window.location.href));
  document.title = metadata?.title ?? '朧月館';
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (metadata) {
    const link = canonical ?? document.createElement('link');
    link.rel = 'canonical';
    link.href = metadata.url;
    if (!canonical) document.head.append(link);
  } else canonical?.remove();

  for (const attribute of ['name', 'property'] as const) {
    const tags: Record<string, string> = metadata?.[attribute] ?? {};
    for (const [key, value] of Object.entries(tags)) {
      const existing = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      const tag = existing ?? document.createElement('meta');
      tag.setAttribute(attribute, key);
      tag.content = value;
      if (!existing) document.head.append(tag);
    }
  }
  if (!metadata) {
    document.head.querySelectorAll('meta[property^="og:"],meta[name^="twitter:"],meta[name="description"]').forEach(tag => tag.remove());
  }
}
