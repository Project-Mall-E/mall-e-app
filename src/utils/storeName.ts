// Stored names that join words. The key is the name in lower case with no separators.
const DISPLAY_NAMES = new Map([
  ['aloyoga', 'Alo Yoga'],
  ['americaneagle', 'American Eagle'],
  ['bananarepublic', 'Banana Republic'],
  ['brandymelville', 'Brandy Melville'],
  ['dolcevita', 'Dolce Vita'],
  ['drmartens', 'Dr. Martens'],
  ['jcrew', 'J.Crew'],
  ['oldnavy', 'Old Navy'],
  ['princesspolly', 'Princess Polly'],
  ['stevemadden', 'Steve Madden'],
]);

// Readable store name for display. The stored value stays the key for following and filtering.
export function formatStoreName(store: string): string {
  const trimmed = store.trim();
  if (!trimmed) return '';
  const known = DISPLAY_NAMES.get(trimmed.replace(/[\s_-]+/g, '').toLowerCase());
  if (known) return known;
  const spaced = trimmed.replace(/[-_]+/g, ' ');
  // A name in all capitals is a raw slug: lower it before capitalizing each word.
  const base = spaced === spaced.toUpperCase() ? spaced.toLowerCase() : spaced;
  return base.replace(/(^|\s)([a-z])/g, (_m, space: string, ch: string) => space + ch.toUpperCase());
}
