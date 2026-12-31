// Packs the extension for the stores. Run: node scripts/pack.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
const out = resolve('../store/bayn-alsalawat-extension.zip');
rmSync(out, { force: true });
// Windows' own tar writes zip files with the forward slashes the stores need.
execFileSync('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', out, '-C', 'extension', ...readdirSync('extension')], { stdio: 'inherit' });
await sharp('docs/icon.svg', { density: 600 }).resize(300).png().toFile('../store/logo-300.png');
