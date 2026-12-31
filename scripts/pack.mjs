// Packs the extension for the stores. Run: node scripts/pack.mjs (Edge and Firefox) or node scripts/pack.mjs chrome
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
const chrome = process.argv[2] === 'chrome';
const out = resolve(`../store/bayn-alsalawat-${chrome ? 'chrome' : 'extension'}.zip`);
let from = 'extension';
if (chrome) { // Chrome warns about the Firefox-only settings, so its copy leaves them out.
  from = mkdtempSync(join(tmpdir(), 'bp-'));
  cpSync('extension', from, { recursive: true });
  const { browser_specific_settings, ...manifest } = JSON.parse(readFileSync(join(from, 'manifest.json'), 'utf8'));
  writeFileSync(join(from, 'manifest.json'), JSON.stringify(manifest, null, 2));
}
rmSync(out, { force: true });
// Windows' own tar writes zip files with the forward slashes the stores need.
execFileSync('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', out, '-C', from, ...readdirSync(from)], { stdio: 'inherit' });
await sharp('docs/icon.svg', { density: 600 }).resize(300).png().toFile('../store/logo-300.png');
