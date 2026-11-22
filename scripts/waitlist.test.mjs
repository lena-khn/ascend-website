// Tests the waitlist SQL (run in PGlite) and the HTTP handler together.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';

import { handle, validateJoin } from '../api/_lib/waitlist.js';
import { localStore } from './dev-server.mjs';

const store = await localStore(await mkdtemp(join(tmpdir(), 'ascend-wl-')));

function call(method, path, body, headers = {}, ip = '1.1.1.1') {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const req = Readable.from(raw ? [Buffer.from(raw)] : []);
  Object.assign(req, { method, url: path, socket: { remoteAddress: ip },
    headers: { host: 'site.test', origin: 'https://site.test', 'content-type': 'application/json', 'content-length': String(raw.length), ...headers } });
  return new Promise((resolve) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(data) { resolve({ status: this.statusCode, body: data ? JSON.parse(data) : null, headers: this.headers }); } };
    handle(req, res, { store, salt: 't', log: { error() {} } });
  });
}
const human = (o) => ({ consent: true, elapsed: 5000, ...o });

test('validation', () => {
  assert.equal(validateJoin(human({ email: 'nope' })).field, 'email');
  assert.equal(validateJoin(human({ email: 'a@b.co', consent: false })).field, 'consent');
  assert.equal(validateJoin(human({ email: 'a@b.co', company: 'x' })).bot, true);
  assert.equal(validateJoin({ email: 'a@b.co', consent: true, elapsed: 200 }).bot, true);
  assert.equal(validateJoin(human({ email: ' A@B.co ', firstName: ' <b>Liv</b> ' })).firstName, 'bLivb');
});

test('join, duplicate, referral, status, leave', async () => {
  const a = await call('POST', '/api/waitlist', human({ email: 'Alex@Example.com', firstName: 'Alex', source: 'twitter' }));
  assert.equal(a.status, 201);
  assert.match(a.body.code, /^[A-F0-9]{10}$/);

  const dup = await call('POST', '/api/waitlist', human({ email: 'alex@example.com' }), {}, '2.2.2.2');
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, undefined); // never leak someone else's code

  const b = await call('POST', '/api/waitlist', human({ email: 'sam@example.com', ref: a.body.code.toLowerCase() }), {}, '3.3.3.3');
  assert.equal(b.status, 201);
  const fake = await call('POST', '/api/waitlist', human({ email: 'kim@example.com', ref: 'ABCDEF1234' }), {}, '3.3.3.3');
  assert.equal(fake.status, 201);

  const st = await call('GET', `/api/waitlist?code=${a.body.code}`);
  assert.equal(st.status, 200);
  assert.equal(st.body.referrals, 1);
  assert.equal(st.body.first_name, 'Alex');

  const rows = (await store.db.query(`select email, first_name, referred_by, source, status, consent_version, ip_hash from waitlist order by created_at`)).rows;
  assert.equal(rows.length, 3);
  assert.equal(rows[0].email, 'alex@example.com');
  assert.equal(rows[0].status, 'waiting');
  assert.equal(rows[1].referred_by, a.body.code);
  assert.equal(rows[2].referred_by, null);
  assert.ok(rows[0].ip_hash && !rows[0].ip_hash.includes('1.1.1.1'));

  const gone = await call('DELETE', `/api/waitlist?code=${b.body.code}`);
  assert.equal(gone.body.status, 'removed');
  assert.equal((await call('GET', `/api/waitlist?code=${b.body.code}`)).status, 404);
  assert.equal((await call('GET', `/api/waitlist?code=${a.body.code}`)).body.referrals, 0);
});

test('rejects bad requests', async () => {
  assert.equal((await call('POST', '/api/waitlist', human({ email: 'x@y.co' }), { origin: 'https://evil.test' })).status, 403);
  assert.equal((await call('POST', '/api/waitlist', human({ email: 'bad' }))).status, 400);
  assert.equal((await call('PUT', '/api/waitlist', {})).status, 405);
  assert.equal((await call('GET', '/api/waitlist?code=../../x')).status, 400);
  const bot = await call('POST', '/api/waitlist', { email: 'bot@spam.co', consent: true, company: 'Acme', elapsed: 9000 });
  assert.equal(bot.status, 200);
  assert.equal((await store.db.query(`select count(*)::int n from waitlist where email = 'bot@spam.co'`)).rows[0].n, 0);
});

test('rate limits per IP', async () => {
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push((await call('POST', '/api/waitlist', human({ email: `r${i}@example.com` }), {}, '9.9.9.9')).status);
  assert.deepEqual(codes.slice(0, 10), Array(10).fill(201));
  assert.deepEqual(codes.slice(10), [429, 429]);
});
