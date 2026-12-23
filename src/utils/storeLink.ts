/**
 * The link to open for a catalog product, or null when the app must not open it. The catalog
 * is outside data, so only an `https:` link may leave the app: `intent:`, `tel:` and the like
 * could start something other than a store page.
 */
export function storeLink(link: string | null | undefined): string | null {
  const value = link?.trim() ?? '';
  if (!value.startsWith('https://')) return null;
  try {
    return new URL(value).protocol === 'https:' ? value : null;
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
}
