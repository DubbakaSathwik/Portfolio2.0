/**
 * Fake keys for tests, assembled at runtime so no key-shaped string is committed to the repository
 * (secret scanners such as gitleaks flag literals that look like real Google, Groq or generic keys).
 */
export const fakeGoogleKey = (tag = 'A') =>
  ['AI', 'za', `Sy${tag}`, '-0123456789', '0123456789', '01234567890'].join('');
export const fakeGroqKey = () => ['gs', 'k_', 'abcdefghij', 'klmnopqrst', 'uvwxyz1234'].join('');
export const fakeAuthKey = () => ['A', 'Q', '.', 'Ab8R6N', 'xFAKE', '_test-', 'key0123456789'].join('');
