// Vercel serverless function: POST/GET/DELETE /api/waitlist
// Secrets come from Vercel environment variables and never reach the browser.
import { handle, supabaseStore } from './_lib/waitlist.js';

const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_SECRET_KEY || '').trim();

let problem = null;
if (!url || !key) problem = 'SUPABASE_URL or SUPABASE_SECRET_KEY is not set.';
else if (/\s/.test(key)) problem = 'SUPABASE_SECRET_KEY contains spaces or line breaks. Paste only the key, on one line.';
else if (key.startsWith('sb_publishable_')) problem = 'SUPABASE_SECRET_KEY is the publishable key. Use the secret key (sb_secret_…).';
if (problem) console.error(`Waitlist misconfigured: ${problem}`);

const store = problem ? null : supabaseStore(url, key);
const salt = (process.env.WAITLIST_IP_SALT || '').trim() || key || 'ascend';

export default function handler(req, res) {
  return handle(req, res, { store, salt });
}
