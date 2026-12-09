// Copies kit files byte-for-byte into the app, as listed in kit/14_CONTRACTS/sync_manifest.json.
// Never edit the copies by hand: kiro_checker fails when a copy differs from the kit.
// Usage: node scripts/sync-kit-data.mjs [--kit kit]
import { cpSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const repo = resolve(new URL('..', import.meta.url).pathname);
const argKit = process.argv.indexOf('--kit');
const kit = resolve(repo, argKit > -1 ? process.argv[argKit + 1] : 'kit');
const manifest = JSON.parse(readFileSync(join(kit, '14_CONTRACTS', 'sync_manifest.json'), 'utf8'));

let files = 0;
const count = (p) => {
  if (!statSync(p).isDirectory()) return 1;
  return 0;
};
for (const { from, to } of manifest.entries) {
  const src = join(kit, from);
  const dst = join(repo, to);
  if (!existsSync(src)) {
    console.error(`sync: missing kit source ${from}`);
    process.exit(1);
  }
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true, force: true });
  files += count(src);
}
console.log(`sync ok: ${manifest.entries.length} entries copied from ${manifest.version}`);
