// Local development server: serves the static site and the waitlist API.
//
//   node scripts/dev-server.mjs            -> http://localhost:4173
//
// With SUPABASE_URL and SUPABASE_SECRET_KEY in the environment it talks to your real Supabase
// project. Without them it runs the exact SQL migration in an in-process Postgres (PGlite),
// stored in website/.data/, so the full flow can be tested offline.

import { mkdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resendMailer } from '../api/_lib/email.js';
import { handle, supabaseStore } from '../api/_lib/waitlist.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.env.PORT || 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

export async function localStore(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  await mkdir(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  const ready = await db.query(`select to_regclass('public.waitlist') as t`);
  if (!ready.rows[0].t) {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await db.exec(`do $$ begin create role ${role}; exception when duplicate_object then null; end $$;`);
    }
    const sql = await readFile(join(root, '..', 'supabase', 'migrations', '20261124000000_waitlist.sql'), 'utf8');
    await db.exec(sql);
  }
  const call = async (fn, args) => {
    const params = args.map((_, i) => `$${i + 1}`).join(', ');
    const r = await db.query(`select public.${fn}(${params}) as r`, args);
    return r.rows[0].r;
  };
  return {
    db,
    join: (a) => call('waitlist_join', [a.email, a.firstName, a.ref, a.source, a.ipHash, '2026-11-23']),
    status: (code) => call('waitlist_status', [code]),
    leave: (code) => call('waitlist_leave', [code]),
  };
}

async function serveStatic(req, res) {
  let path = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  if (path.endsWith('/')) path += 'index.html';
  let file = normalize(join(root, path));
  if (!file.startsWith(root) || /[\\/](api|scripts|node_modules|\.data)[\\/]/.test(file.slice(root.length))) {
    res.writeHead(404).end('Not found');
    return;
  }
  // Clean URLs like Vercel: /privacy -> /privacy.html
  if (!extname(file)) file += '.html';
  try {
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    const body = await readFile(join(root, '404.html')).catch(() => 'Not found');
    res.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(body);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const store = url && key ? supabaseStore(url, key) : await localStore(join(root, '.data', 'pglite'));
  const salt = process.env.WAITLIST_IP_SALT || 'dev-salt';
  const mailer = resendMailer({ apiKey: process.env.RESEND_API_KEY, from: process.env.WELCOME_FROM, siteUrl: process.env.SITE_URL || `http://localhost:${port}` });

  createServer((req, res) => {
    if (req.url.startsWith('/api/waitlist')) return handle(req, res, { store, salt, mailer });
    return serveStatic(req, res);
  }).listen(port, () => {
    console.log(`ASCEND website: http://localhost:${port}  (storage: ${url && key ? 'Supabase' : 'local PGlite'}, welcome email: ${mailer ? 'on' : 'off'})`);
  });
}
