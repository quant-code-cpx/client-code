export const CITATION_PROTOCOL = 'citation:';

export function safeMarkdownUrl(url: string): string {
  const value = url.trim();
  if (value.startsWith(CITATION_PROTOCOL)) return value;
  if (/^https?:\/\//i.test(value) || /^mailto:/i.test(value)) return value;
  if (value.startsWith('#')) return value;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  return '';
}
