export const MAX_USERNAME_LENGTH = 50;

// Control characters, invisible characters and unusual spaces. The database refuses the same list
// (supabase/migrations/20261223180000_profile_field_limits.sql in Project-Mall-E/scripts).
const HIDDEN_CHARACTERS = new RegExp(
  '[\\u0000-\\u001F\\u007F-\\u00A0\\u00AD\\u034F\\u061C\\u115F\\u1160\\u1680\\u17B4\\u17B5\\u180B-\\u180F' +
    '\\u2000-\\u200F\\u2028-\\u202F\\u205F-\\u206F\\u2800\\u3000\\u3164\\uFE00-\\uFE0F\\uFEFF\\uFFA0' +
    '\\uFFF0-\\uFFFB\\u{1D173}-\\u{1D17A}\\u{E0000}-\\u{E0FFF}]',
  'u',
);

/** Returns why a username cannot be saved, or null if it can. Surrounding spaces are not counted. */
export function usernameError(username: string): string | null {
  const value = username.trim();
  if (value.length > MAX_USERNAME_LENGTH) {
    return `Username must be ${MAX_USERNAME_LENGTH} characters or less.`;
  }
  if (HIDDEN_CHARACTERS.test(value)) {
    return 'Username cannot contain hidden characters or some emoji.';
  }
  return null;
}
