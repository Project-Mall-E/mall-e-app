import { setSessionFromUrl, AUTH_REDIRECT_URL as CALLBACK } from './authRedirect';
import { supabase } from './supabase';

jest.mock('./supabase', () => ({ supabase: { auth: { exchangeCodeForSession: jest.fn() } } }));

const exchange = supabase.auth.exchangeCodeForSession as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  exchange.mockResolvedValue({ error: null });
});

it('signs in with a good link', async () => {
  await expect(setSessionFromUrl(`${CALLBACK}?code=good`)).resolves.toBe('signed_in');
  expect(exchange).toHaveBeenCalledWith('good');
});

it.each([
  ['an expired link, error in the query', `${CALLBACK}?error=access_denied&error_code=otp_expired`, 'expired'],
  ['an expired link, error after #', `${CALLBACK}#error=access_denied&error_code=otp_expired`, 'expired'],
  ['another server error', `${CALLBACK}?error=server_error`, 'invalid'],
  ['a link without a code', CALLBACK, 'invalid'],
  ['tokens in the link', `${CALLBACK}#access_token=a&refresh_token=b`, 'invalid'],
])('does not ask the server for %s', async (_name, url, reason) => {
  await expect(setSessionFromUrl(url)).resolves.toBe(reason);
  expect(exchange).not.toHaveBeenCalled();
});

it.each([
  ['a used link', { code: 'flow_state_not_found' }, 'expired'],
  ['no secret on this phone', { name: 'AuthPKCECodeVerifierMissingError' }, 'other_phone'],
  ['the secret of another request', { code: 'bad_code_verifier' }, 'other_phone'],
  ['no network', { name: 'AuthRetryableFetchError' }, 'offline'],
  ['an unknown refusal', { code: 'unexpected_failure' }, 'invalid'],
])('reads the answer for %s', async (_name, error, reason) => {
  exchange.mockResolvedValue({ error });
  await expect(setSessionFromUrl(`${CALLBACK}?code=abc`)).resolves.toBe(reason);
});

it('does not throw when the exchange does', async () => {
  exchange.mockRejectedValue(new Error('storage'));
  await expect(setSessionFromUrl(`${CALLBACK}?code=abc`)).resolves.toBe('invalid');
});
