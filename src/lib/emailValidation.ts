// cspell:disable -- the typo table holds deliberate misspellings
const EMAIL_PATTERN = /^[^\s@]+@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]{2,})$/i;

// Known misspellings only. A generic distance match would flag real domains.
const TYPO_DOMAINS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.om': 'gmail.com',
  'yahooo.com': 'yahoo.com',
  'yaho.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outlook.co': 'outlook.com',
  'outlook.con': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icloud.co': 'icloud.com',
  'icloud.con': 'icloud.com',
};

// Domains that never receive mail, so a confirmation email to them always bounces.
const NON_DELIVERABLE_DOMAINS = ['example.com', 'example.org', 'example.net', 'test.com', 'localhost.com'];

/** Returns an error message, or null when the email looks deliverable. */
export function validateEmail(rawEmail: string): string | null {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return 'Please enter your email.';
  if (!EMAIL_PATTERN.test(email) || email.includes('..') || email.startsWith('.') || email.includes('.@')) {
    return 'Please enter a valid email address.';
  }
  const domain = email.slice(email.lastIndexOf('@') + 1);
  if (NON_DELIVERABLE_DOMAINS.includes(domain) || domain.endsWith('.test') || domain.endsWith('.invalid')) {
    return 'Please use a real email address that can receive mail.';
  }
  const suggestion = TYPO_DOMAINS[domain];
  if (suggestion) {
    const local = email.slice(0, email.lastIndexOf('@'));
    return `Did you mean ${local}@${suggestion}? Check your email address.`;
  }
  return null;
}
