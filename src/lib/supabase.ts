import { createClient } from '@supabase/supabase-js';

// Two clients:
//   - `supabase`      — public key, safe in the browser. Subject to RLS.
//   - `supabaseAdmin` — secret key (formerly "service role"), server-only.
//     Bypasses RLS. Use ONLY from route handlers / server components.
//
// Supabase has been renaming things in the dashboard. Accept both the old
// and new env-var names so whichever you copied from the dashboard works:
//   public  key: NEXT_PUBLIC_SUPABASE_ANON_KEY  or  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
//   secret  key: SUPABASE_SECRET_KEY             or  SUPABASE_SERVICE_ROLE_KEY
//
// IMPORTANT (Next.js gotcha): env vars are read at server boot. After editing
// .env.local you MUST restart `npm run dev` — hot reload does not pick them up.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

const publicKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const secret =
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url) {
  throw new Error(
    'Missing NEXT_PUBLIC_SUPABASE_URL. Add it to .env.local and restart `npm run dev`.',
  );
}
if (!publicKey) {
  throw new Error(
    'Missing Supabase public key. Set either NEXT_PUBLIC_SUPABASE_ANON_KEY ' +
      '(legacy `eyJ…` JWT) or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ' +
      '(new `sb_publishable_…`) in .env.local. The NEXT_PUBLIC_ prefix is ' +
      'REQUIRED — without it, Next.js does not expose the var. Restart ' +
      '`npm run dev` after any .env.local change.',
  );
}

export const supabase = createClient(url, publicKey);

export const supabaseAdmin = secret
  ? createClient(url, secret, { auth: { persistSession: false } })
  : supabase;
