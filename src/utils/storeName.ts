// Readable store name for display. The stored value stays the key for following and filtering.
export function formatStoreName(store: string): string {
  const trimmed = store.trim();
  if (!trimmed) return '';
  const spaced = trimmed.replace(/[-_]+/g, ' ');
  // A name in all capitals is a raw slug: lower it before capitalizing each word.
  const base = spaced === spaced.toUpperCase() ? spaced.toLowerCase() : spaced;
  return base.replace(/(^|\s)([a-z])/g, (_m, space: string, ch: string) => space + ch.toUpperCase());
}
