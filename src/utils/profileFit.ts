/**
 * What the shopping profile asks of a feed: its sections and saved sizes, as search arguments.
 * Sizes are private: do not log them.
 */
import { SECTION_LABELS, type Section, type SizePreferences, genderForSections } from './sizeProfile';

export type ProfileFit = {
  /** The gender the profile starts the Gender filter with. Another choice there drops the fit. */
  gender: string | null;
  sections: Section[];
  sizeRanges: string[];
  sizes: { section: Section; sizes: string[] }[];
  /** The user asked to see all sizes. The sections still apply. */
  allSizes: boolean;
};

/** Null when the profile has no section: the feed is then the same as without this. */
export function profileFit(sections: Section[], prefs: SizePreferences | null): ProfileFit | null {
  if (sections.length === 0) return null;
  const sizes = sections.flatMap(section => {
    const values = Object.entries(prefs?.[section] ?? {})
      .filter(([field]) => field !== 'ranges')
      .flatMap(([, list]) => list);
    return values.length > 0 ? [{ section, sizes: [...new Set(values)] }] : [];
  });
  // The search has one range list for every section. A range saved for one section would hide
  // products of a section that has none, so ranges are sent only when each section has its own.
  const ranges = sections.map(section => prefs?.[section]?.ranges ?? []);
  const sizeRanges = ranges.every(list => list.length > 0) ? [...new Set(ranges.flat())] : [];
  return { gender: genderForSections(sections), sections, sizeRanges, sizes, allSizes: false };
}

export function fitHasSizes(fit: ProfileFit): boolean {
  return fit.sizes.length > 0 || fit.sizeRanges.length > 0;
}

export const sectionsLabel = (sections: Section[]): string => sections.map(s => SECTION_LABELS[s]).join(', ');
