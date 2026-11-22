// Vercel serverless function: POST/GET/DELETE /api/waitlist
// Secrets come from Vercel environment variables and never reach the browser.
import { handle, supabaseStore } from './_lib/waitlist.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const store = url && key ? supabaseStore(url, key) : null;
const salt = process.env.WAITLIST_IP_SALT || key || 'ascend';

export default function handler(req, res) {
  return handle(req, res, { store, salt });
}
