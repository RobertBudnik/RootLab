// Lets a signed-in user delete their own account for good.
//
// The desktop client only ever holds the public anon key, which cannot delete an
// auth user. This function runs server-side with the service_role key that
// Supabase injects into every edge function (SUPABASE_SERVICE_ROLE_KEY); that key
// never leaves the server and is never shipped in the client.
//
// verify_jwt is on, so the platform rejects any request without a valid Supabase
// JWT before this code runs. We then resolve the caller from their own token and
// delete exactly that user. Deleting the auth user cascades to profiles, progress
// and ranking (all reference auth.users with on delete cascade).
//
// Deploy:  supabase functions deploy delete-account
// (verify_jwt stays on, the default).

import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '');
  if (!jwt) {
    return new Response(JSON.stringify({ error: 'no_token' }), {
      status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  // Resolve the caller from their own token, then delete only that user.
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data?.user) {
    return new Response(JSON.stringify({ error: 'invalid_token' }), {
      status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const del = await admin.auth.admin.deleteUser(data.user.id);
  if (del.error) {
    return new Response(JSON.stringify({ error: del.error.message }), {
      status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
});
