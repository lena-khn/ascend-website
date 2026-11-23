// Production build for Vercel: copies the public files into dist/ and points canonical URLs,
// social-preview tags and the sitemap at the real domain.
//
// Domain: SITE_URL if set (e.g. https://ascend.app), otherwise Vercel's production domain.
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');
const PLACEHOLDER = 'https://ascend-waitlist.vercel.app';
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const site = (process.env.SITE_URL || (host ? `https://${host}` : PLACEHOLDER)).replace(/\/$/, '');

const PUBLIC = ['index.html', 'privacy.html', 'app-privacy.html', 'terms.html', '404.html', 'favicon-32.png', 'favicon.png',
  'apple-touch-icon.png', 'site.webmanifest', 'robots.txt', 'sitemap.xml', 'assets'];
const REWRITE = /\.(html|xml|txt)$/;

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const item of PUBLIC) await cp(join(root, item), join(dist, item), { recursive: true });

let missing = 0;
for (const file of await readdir(dist)) {
  if (!REWRITE.test(file)) continue;
  const path = join(dist, file);
  const text = (await readFile(path, 'utf8')).replaceAll(PLACEHOLDER, site);
  await writeFile(path, text);
  // Every local asset referenced from HTML must exist.
  if (file.endsWith('.html')) {
    for (const [, ref] of text.matchAll(/(?:src|href)="(\/[^"#?]*)/g)) {
      if (ref === '/' || ['/privacy', '/app-privacy', '/terms'].includes(ref)) continue;
      try { await stat(join(dist, ref)); } catch { console.error(`Missing file referenced in ${file}: ${ref}`); missing++; }
    }
  }
}
if (missing) process.exit(1);
console.log(`Built dist/ for ${site}`);
