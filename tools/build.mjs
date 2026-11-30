// Copies the app into dist/ for Cloudflare Pages and stamps the offline cache version with a
// fingerprint of the files, so phones always pick up a new release (no manual VERSION bump).
// Run from the momentum folder:  node tools/build.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const APP = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
APP.forEach((p) => cpSync(join(root, p), join(dist, p), { recursive: true }));

const hash = createHash('sha256');
const walk = (dir) =>
  readdirSync(dir)
    .sort()
    .forEach((f) => {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (!p.endsWith('sw.js')) hash.update(f).update(readFileSync(p));
    });
walk(dist);
const version = 'momentum-' + hash.digest('hex').slice(0, 10);
const swPath = join(dist, 'sw.js');
writeFileSync(swPath, readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));
console.log(`Built dist/ (${version})`);
