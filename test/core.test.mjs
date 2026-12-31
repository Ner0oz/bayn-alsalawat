import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as core from '../src/core.js';
const { zones, cities } = JSON.parse(readFileSync(new URL('../src/cities.json', import.meta.url)));
const city = (id, from = 540, to = 1020) => { const c = cities.find(x => x[0] === id); return { id, iso: c[2], lat: c[4], lng: c[5], tz: zones[c[6]], from, to }; };
const opt = { len: 60, keep: 30, method: 'auto', asr: 'auto' };
const hm = (c, ms) => { const m = core.parts(c.tz, ms).min; return `${String(m / 60 | 0).padStart(2, 0)}:${String(m % 60).padStart(2, 0)}`; };

test('local time survives a round trip in every zone, including clock-change days', () => {
  for (const tz of zones) for (const [mo, d] of [[1, 15], [3, 28], [7, 1], [10, 31]]) {
    const p = core.parts(tz, core.zoned(tz, 2027, mo, d, 13 * 60));
    assert.deepEqual([p.mo, p.d, p.min], [mo, d, 780], tz);
  }
});
test('prayers are in order and Dhuhr falls on the requested local date, everywhere', () => {
  for (const c of cities) {
    const k = city(c[0]);
    for (const [mo, d] of [[1, 4], [6, 21]]) {
      const p = core.prayerDay(k, 2027, mo, d, opt);
      const seq = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(x => p[x]);
      assert.ok(seq.every((v, i) => !i || v > seq[i - 1]), `${c[0]} ${mo}/${d} out of order`);
      assert.equal(core.parts(k.tz, p.dhuhr).d, d, c[0]);
    }
  }
});
test('suggested times never touch a prayer, and strict ones stay inside work hours', () => {
  const groups = [['jeddah-sa', 'london-gb', 'lahore-pk'], ['jeddah-sa', 'kuala-lumpur-my'], ['new-york-us', 'cairo-eg', 'istanbul-tr'], ['sydney-au', 'london-gb', 'los-angeles-us']];
  for (const g of groups) for (let d = 1; d <= 28; d++) for (const mo of ['02', '06', '10']) {
    const list = g.map(x => city(x));
    const r = core.findTimes(list, `2027-${mo}-${String(d).padStart(2, 0)}`, opt);
    assert.ok(r.picks.length, g.join());
    for (const s of r.picks) for (const c of list) {
      const v = core.check(c, s, opt.len, opt);
      assert.notEqual(v.state, 'prayer');
      if (r.strict) assert.equal(v.state, 'free');
    }
  }
});
test('Friday keeps an hour for Jumuah and Ramadan keeps an hour for iftar', () => {
  const j = city('jeddah-sa');
  const [a, b] = core.dayRange(j, '2027-01-08');
  const fri = core.prayersBetween(j, a, b, opt).find(p => p.name === 'jumuah');
  assert.equal(fri.end - fri.start, 3600000);
  assert.ok(core.isRamadan(2027, 2, 20)); assert.ok(!core.isRamadan(2027, 4, 20));
  const [c, d] = core.dayRange(j, '2027-02-20');
  assert.ok(core.prayersBetween(j, c, d, opt).some(p => p.name === 'iftar'));
});
test('times that already passed are not suggested', () => {
  const j = city('jeddah-sa'), now = core.zoned(j.tz, 2027, 1, 4, 14 * 60);
  assert.ok(core.findTimes([j], '2027-01-04', opt, now).picks.every(s => s >= now));
});
test('Isha never comes before Maghrib in the northern summer', () => {
  for (const [id, mo, d] of [['the-hague-nl', 7, 19], ['bristol-gb', 7, 21], ['nefteyugansk-ru', 8, 22]]) {
    const c = city(id), p = core.prayerDay(c, 2027, mo, d, opt), eve = core.prayerDay(c, 2027, mo, d - 1, opt);
    assert.ok(Math.abs(p.isha - eve.isha - core.DAY) < 10 * core.MIN, id);
  }
});
if (process.env.SHOW) for (const id of ['jeddah-sa', 'london-gb', 'lahore-pk', 'istanbul-tr', 'new-york-us', 'kuala-lumpur-my', 'cairo-eg']) {
  const c = city(id), p = core.prayerDay(c, 2027, 1, 4, opt);
  console.log(id, ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => hm(c, p[k])).join(' '));
}
