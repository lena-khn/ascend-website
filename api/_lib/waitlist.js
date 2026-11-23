// Shared waitlist logic: input validation, abuse protection and storage.
// Storage is Supabase (Postgres) through the security-definer functions in
// supabase/migrations/20261124000000_waitlist.sql, called with the server-only secret key.
// The local dev server swaps in an in-process Postgres (PGlite) that runs the same SQL.

import { createHash } from 'node:crypto';

export const CONSENT_VERSION = '2026-11-23';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_RE = /^[A-F0-9]{10}$/;
const MAX_BODY = 4096;

/** Turns a JSON-ish body into validated fields, or returns { error }. */
export function validateJoin(body) {
  if (!body || typeof body !== 'object') return { error: 'Please fill in the form and try again.' };

  // Honeypot: a field hidden from people. Bots that fill every input end here.
  if (typeof body.company === 'string' && body.company.trim() !== '') return { bot: true };

  // Humans take more than a moment to type an email. Bots post instantly.
  const elapsed = Number(body.elapsed);
  if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < 1500) return { bot: true };

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email) return { error: 'Please enter your email address.', field: 'email' };
  if (email.length > 254 || !EMAIL_RE.test(email)) return { error: 'That email address doesn’t look right.', field: 'email' };

  let firstName = typeof body.firstName === 'string' ? body.firstName.trim().replace(/\s+/g, ' ') : '';
  if (firstName.length > 60) return { error: 'Please use a shorter first name (60 characters max).', field: 'firstName' };
  // Strip anything that isn't a letter, mark, space, apostrophe, hyphen or dot.
  firstName = firstName.replace(/[^\p{L}\p{M}\s'’.-]/gu, '').trim();

  if (body.consent !== true) return { error: 'Please agree to the privacy notice to join.', field: 'consent' };

  const ref = typeof body.ref === 'string' && CODE_RE.test(body.ref.trim().toUpperCase()) ? body.ref.trim().toUpperCase() : null;
  const source = typeof body.source === 'string' ? body.source.replace(/[^\w.\-:/ ]/g, '').slice(0, 80) || null : null;

  return { email, firstName: firstName || null, ref, source };
}

export function validCode(code) {
  return typeof code === 'string' && CODE_RE.test(code.trim().toUpperCase()) ? code.trim().toUpperCase() : null;
}

export function hashIp(ip, salt) {
  if (!ip) return null;
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

/** Supabase storage through PostgREST RPC. Never exposed to the browser. */
export function supabaseStore(url, secretKey) {
  const call = async (fn, args) => {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: secretKey,
        // Legacy service_role keys are JWTs and go in Authorization too. New sb_secret_ keys
        // must only be sent as `apikey`; the gateway maps them to the service role.
        ...(secretKey.startsWith('eyJ') ? { Authorization: `Bearer ${secretKey}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Supabase ${fn} failed: ${res.status} ${text.slice(0, 200)}`);
    }
    return res.json();
  };
  return {
    join: (a) => call('waitlist_join', {
      p_email: a.email, p_first_name: a.firstName, p_referred_by: a.ref,
      p_source: a.source, p_ip_hash: a.ipHash, p_consent_version: CONSENT_VERSION,
    }),
    status: (code) => call('waitlist_status', { p_code: code }),
    leave: (code) => call('waitlist_leave', { p_code: code }),
  };
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || null;
}

async function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') return JSON.parse(req.body);
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8'));
    return req.body;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

/** Rejects cross-site posts: the form only works from our own pages. */
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients; the other limits still apply
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

/**
 * HTTP handler shared by the Vercel function and the dev server.
 *   POST   /api/waitlist            join
 *   GET    /api/waitlist?code=…     referral count for your own code
 *   DELETE /api/waitlist?code=…     leave the waitlist
 */
export async function handle(req, res, { store, salt, mailer = null, log = console }) {
  const url = new URL(req.url, 'http://local');
  try {
    if (!store) {
      log.error('Waitlist storage is not configured (SUPABASE_URL / SUPABASE_SECRET_KEY missing).');
      return send(res, 503, { error: 'The waitlist is temporarily unavailable. Please try again soon.' });
    }

    if (req.method === 'POST') {
      if (!sameOrigin(req)) return send(res, 403, { error: 'Please use the form on our website.' });
      const type = String(req.headers['content-type'] || '');
      if (!type.includes('application/json')) return send(res, 415, { error: 'Unsupported request.' });
      const len = Number(req.headers['content-length'] || 0);
      if (len > MAX_BODY) return send(res, 413, { error: 'Request too large.' });

      let body;
      try {
        body = await readBody(req);
      } catch (e) {
        return send(res, e.status || 400, { error: 'Please fill in the form and try again.' });
      }

      const v = validateJoin(body);
      // Pretend success to bots so they don't adapt; nothing is stored.
      if (v.bot) return send(res, 200, { status: 'joined', code: null, referrals: 0 });
      if (v.error) return send(res, 400, { error: v.error, field: v.field });

      const result = await store.join({ ...v, ipHash: hashIp(clientIp(req), salt) });
      if (result.status === 'joined') {
        // Welcome email. Awaited (serverless functions stop after responding) but never fatal.
        let emailed = false;
        if (mailer && result.code) {
          try { emailed = (await mailer({ email: v.email, firstName: v.firstName, code: result.code })) === true; }
          catch (e) { log.error('Welcome email error:', e?.message || e); }
        }
        return send(res, 201, { ...result, emailed });
      }
      if (result.status === 'exists') return send(res, 409, { status: 'exists', error: 'You’re already on the list with this email. We’ll be in touch.' });
      if (result.status === 'rate_limited') return send(res, 429, { error: 'Too many attempts. Please wait a while and try again.' });
      throw new Error(`Unexpected result ${JSON.stringify(result)}`);
    }

    if (req.method === 'GET' || req.method === 'DELETE') {
      const code = validCode(url.searchParams.get('code'));
      if (!code) return send(res, 400, { error: 'Invalid code.' });
      if (req.method === 'DELETE' && !sameOrigin(req)) return send(res, 403, { error: 'Please use our website.' });
      const result = req.method === 'GET' ? await store.status(code) : await store.leave(code);
      if (result.status === 'not_found') return send(res, 404, { status: 'not_found' });
      return send(res, 200, result);
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return send(res, 405, { error: 'Method not allowed.' });
  } catch (e) {
    log.error('Waitlist error:', e?.message || e);
    return send(res, 500, { error: 'Something went wrong on our side. Please try again in a moment.' });
  }
}
