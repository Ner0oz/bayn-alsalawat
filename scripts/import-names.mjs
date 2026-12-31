// One-off: pulls Arabic names and newer spellings from Natural Earth (public domain) into data/names.json.
// Usage: node scripts/import-names.mjs path/to/ne_10m_populated_places.geojson
import { readFileSync, writeFileSync } from 'node:fs';
const places = JSON.parse(readFileSync(process.argv[2], 'utf8')).features.map(f => f.properties);
const SKIP = new Set(['pec-xk', 'pec-rs']); // the source puts this city at the wrong place
const plain = s => (s || '').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
const out = {};
for (const [id, name, , , lat, lng] of JSON.parse(readFileSync(new URL('../src/cities.json', import.meta.url), 'utf8')).cities) {
  // Same name nearby, or else a different name at the very same point (a renamed city).
  const near = places.map(p => [Math.hypot(p.LATITUDE - lat, p.LONGITUDE - lng), p]).filter(x => x[0] < .5).sort((a, b) => a[0] - b[0]);
  const p = (near.find(([, p]) => [p.NAME, p.NAMEASCII, p.NAME_EN].some(n => plain(n) === plain(name))) || near.find(([d]) => d < .003))?.[1];
  if (!p?.NAME_AR || SKIP.has(id)) continue;
  const ar = p.NAME_AR.replace(/[\u200e\u200f]/g, '').replace(/\s*\(.*?\)/g, '').replace(/^(بلدية|محافظة|مدينة|ولاية) /, '').trim();
  const also = [...new Set([p.NAME, p.NAME_EN].filter(n => n && plain(n) !== plain(name)))].join(' | ');
  out[id] = also ? [ar, also] : [ar];
}
writeFileSync(new URL('../data/names.json', import.meta.url), JSON.stringify(out, null, 0).replace(/\],/g, '],\n'));
console.log(Object.keys(out).length, 'names');
