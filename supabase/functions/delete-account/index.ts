// Deletes the signed-in caller's account: avatar files, then the auth user.
// An account with a password must send it as `current_password`.
// Profile rows and other user data are removed by the foreign keys that cascade from auth.users.
// Deploy: supabase functions deploy delete-account
import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

const PAGE_SIZE = 100;

type Bucket = ReturnType<ReturnType<typeof createClient>['storage']['from']>;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// The same rule as the app: an account with no listed identity counts as having a password.
function hasPassword(identities: { provider: string }[] | undefined) {
  if (!identities || identities.length === 0) return true;
  return identities.some(i => i.provider === 'email');
}

async function readPassword(req: Request): Promise<string> {
  try {
    const body = await req.json();
    return typeof body?.current_password === 'string' ? body.current_password : '';
  } catch {
    return '';
  }
}

/** Returns the refusal to send, or null when the password belongs to the email. */
async function checkPassword(url: string, email: string | undefined, password: string) {
  if (!password) return json({ error: 'Enter your current password' }, 400);
  if (!email) return json({ error: 'Could not check your password' }, 500);
  // A client of its own that saves no session.
  const probe = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (!error) {
    await probe.auth.signOut({ scope: 'local' });
    return null;
  }
  if (error.code === 'invalid_credentials') return json({ error: 'The current password is wrong.' }, 403);
  if (error.status === 429) return json({ error: 'Too many attempts. Wait a few minutes and try again.' }, 429);
  return json({ error: 'Could not check your password' }, 500);
}

/**
 * Removes every file under the folder, subfolders included, and returns how many it removed.
 * One list call returns one page, so it lists again from the start until nothing is left.
 * Null means files may remain.
 */
async function emptyFolder(bucket: Bucket, folder: string): Promise<number | null> {
  let total = 0;
  for (;;) {
    const { data: entries, error: listError } = await bucket.list(folder, { limit: PAGE_SIZE });
    if (listError || !entries) return null;
    if (entries.length === 0) return total;

    const files: string[] = [];
    let removedThisPass = 0;
    for (const entry of entries) {
      const path = `${folder}/${entry.name}`;
      // A subfolder has no id.
      if (entry.id) {
        files.push(path);
        continue;
      }
      const inside = await emptyFolder(bucket, path);
      if (inside === null) return null;
      removedThisPass += inside;
    }

    if (files.length > 0) {
      const { data: removed, error: removeError } = await bucket.remove(files);
      if (removeError || !removed) return null;
      removedThisPass += removed.length;
    }

    // Entries that are listed but cannot be removed would repeat forever.
    if (removedThisPass === 0) return null;
    total += removedThisPass;
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'Not signed in' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  // Identify the caller from their own token; never trust an id sent in the body.
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData.user) return json({ error: 'Not signed in' }, 401);
  const userId = userData.user.id;

  // Before anything is removed. The email comes from the verified token, never from the request.
  if (hasPassword(userData.user.identities)) {
    const refusal = await checkPassword(url, userData.user.email, await readPassword(req));
    if (refusal) return refusal;
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if ((await emptyFolder(admin.storage.from('avatars'), userId)) === null) {
    return json({ error: 'Could not remove your files, so your account was not deleted. Try again.' }, 500);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return json({ error: 'Could not delete your account' }, 500);

  return json({ ok: true }, 200);
});
