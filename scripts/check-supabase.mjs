// Checks the Supabase connection without writing anything:
//   node --env-file=.env.local scripts/check-supabase.mjs
// Looks up a code that can't exist, so a healthy setup answers {"status":"not_found"}.
import { supabaseStore } from '../api/_lib/waitlist.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY (put them in website/.env.local).');
  process.exit(1);
}
if (key.startsWith('sb_publishable_') || /"role":"anon"/.test(Buffer.from(key.split('.')[1] || '', 'base64').toString())) {
  console.error('That looks like the publishable/anon key. The waitlist needs the secret (service_role) key.');
  process.exit(1);
}
try {
  const res = await supabaseStore(url, key).status('0000000000');
  if (res?.status === 'not_found') console.log('Connected to Supabase. Waitlist functions are installed.');
  else console.log('Unexpected answer:', res);
} catch (e) {
  const msg = String(e.message);
  if (msg.includes('PGRST202') || msg.includes('Could not find the function')) console.error('Connected, but the waitlist SQL has not been run yet (supabase/migrations/20261124000000_waitlist.sql).');
  else if (msg.includes('401') || msg.includes('403')) console.error('Supabase rejected the key. Use the secret key (sb_secret_…) or the legacy service_role key.');
  else console.error('Could not reach Supabase:', msg);
  process.exit(1);
}
