// Vercel serverless function: POST/GET/DELETE /api/waitlist
// Secrets come from Vercel environment variables and never reach the browser.
import { resendMailer } from './_lib/email.js';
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

// Welcome email (optional): RESEND_API_KEY + WELCOME_FROM, e.g. "ASCEND <hello@yourdomain.com>".
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = (process.env.SITE_URL || (host ? `https://${host}` : '')).trim();
const mailer = resendMailer({ apiKey: (process.env.RESEND_API_KEY || '').trim(), from: (process.env.WELCOME_FROM || '').trim(), siteUrl });
if (!mailer) console.warn('Welcome email is off: set RESEND_API_KEY and WELCOME_FROM to enable it.');

export default function handler(req, res) {
  return handle(req, res, { store, salt, mailer });
}
