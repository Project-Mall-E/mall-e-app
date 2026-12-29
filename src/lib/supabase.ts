import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/db';
import { sessionStorage } from './sessionStorage';
import { installWebCrypto } from './webCryptoPolyfill';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

// Without it the PKCE challenge falls back to the weaker "plain" method.
installWebCrypto();

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: sessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    // PKCE ties an email link to the device that started the sign-in (see authRedirect.ts).
    flowType: 'pkce',
  },
});
