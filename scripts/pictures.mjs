// Draws the preview pictures and logo files with Edge. Run: node scripts/pictures.mjs
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
mkdirSync('../store', { recursive: true }); mkdirSync('../brand', { recursive: true });
const shot = ([page, out, w, h]) => new Promise((ok, no) => execFile(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--virtual-time-budget=4000', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'bp-')), `--window-size=${w},${h}`, '--screenshot=' + resolve(out), pathToFileURL(resolve('art/' + page.split('?')[0])) + (page.includes('?') ? '?' + page.split('?')[1] : '')], { timeout: 40000 }, e => e ? no(e) : ok()));
const jobs = [['card.html', 'docs/card.png', 1200, 630], ['card.html', 'docs/card-square.png', 800, 800], ['card.html?ar', 'docs/card-ar.png', 1200, 630], ['card.html?ar', 'docs/card-square-ar.png', 800, 800], ['logo.html?dark', '../brand/logo-dark.png', 1200, 630], ['logo.html?light', '../brand/logo-light.png', 1200, 630],
  ['store.html?en', '../store/screenshot-en.png', 1280, 800], ['store.html?ar', '../store/screenshot-ar.png', 1280, 800], ['store.html?tile', '../store/tile.png', 440, 280]];
for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(shot));
await sharp('docs/icon.svg', { density: 1200 }).resize(1024).png().toFile('../brand/logo-icon.png');
