// Time zones, prayer windows and the search for a good slot. No DOM in here.
import { Coordinates, CalculationMethod, HighLatitudeRule, Madhab, PolarCircleResolution, PrayerTimes } from 'adhan';

export const MIN = 60000, DAY = 86400000;
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

const COUNTRY_METHOD = {
  SA: 'UmmAlQura', AE: 'Dubai', KW: 'Kuwait', QA: 'Qatar', TR: 'Turkey', IR: 'Tehran',
  EG: 'Egyptian', SD: 'Egyptian', LY: 'Egyptian', SY: 'Egyptian', LB: 'Egyptian',
  PK: 'Karachi', IN: 'Karachi', BD: 'Karachi', AF: 'Karachi',
  SG: 'Singapore', MY: 'Singapore', ID: 'Singapore', BN: 'Singapore',
  US: 'NorthAmerica', CA: 'NorthAmerica', GB: 'MoonsightingCommittee',
};
const HANAFI = new Set(['PK', 'IN', 'BD', 'AF', 'UZ', 'KZ', 'KG', 'TJ', 'TM']);
// Weekend days, 0 = Sunday. Anything not listed is Saturday and Sunday.
const FRI_SAT = ['SA', 'EG', 'JO', 'KW', 'QA', 'BH', 'OM', 'IQ', 'SY', 'YE', 'LY', 'SD', 'DZ', 'BD', 'PS', 'MV', 'IL'];
const WEEKEND = { ...Object.fromEntries(FRI_SAT.map(c => [c, [5, 6]])), IR: [5], AF: [5], BN: [5, 0] };

/** These places stopped changing their clocks in 2026, and many browsers do not know it yet. Checked with the IANA list 2026f. */
export const FIXED = { 'Africa/Casablanca': 'Etc/GMT', 'Africa/El_Aaiun': 'Etc/GMT', 'America/Vancouver': 'Etc/GMT+7', 'America/Edmonton': 'Etc/GMT+6', 'America/Inuvik': 'Etc/GMT+6', 'America/Winnipeg': 'Etc/GMT+5' };
const fmts = {};
export function parts(tz, ms) {
  const f = fmts[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const p = {};
  for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
  return { y: p.year, mo: p.month, d: p.day, min: p.hour * 60 + p.minute, wd: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() };
}
/** The instant at which a clock in `tz` shows the given local date and minute of the day. */
export function zoned(tz, y, mo, d, min = 0) {
  const want = Date.UTC(y, mo - 1, d, 0, min);
  let t = want;
  for (let i = 0; i < 3; i++) {
    const p = parts(tz, t);
    const diff = want - Date.UTC(p.y, p.mo - 1, p.d, 0, p.min);
    if (!diff) break;
    t += diff;
  }
  return t;
}
export const weekendDays = city => WEEKEND[city.iso] || [6, 0];
export const methodOf = (city, opt) => opt.method === 'auto' ? COUNTRY_METHOD[city.iso] || 'MuslimWorldLeague' : opt.method;
export const isWeekend = (city, ms) => weekendDays(city).includes(parts(city.tz, ms).wd);

let hijri;
export function isRamadan(y, mo, d) {
  hijri ||= new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { month: 'numeric', timeZone: 'UTC' });
  return hijri.formatToParts(Date.UTC(y, mo - 1, d, 12)).find(p => p.type === 'month').value === '9';
}

const cache = new Map();
/** Prayer times for one local date, as epoch milliseconds. */
export function prayerDay(city, y, mo, d, opt) {
  const key = [city.id, y, mo, d, opt.method, opt.asr].join();
  if (cache.has(key)) return cache.get(key);
  const method = methodOf(city, opt);
  const params = CalculationMethod[method]();
  params.madhab = (opt.asr === 'auto' ? HANAFI.has(city.iso) : opt.asr === 'hanafi') ? Madhab.Hanafi : Madhab.Shafi;
  const where = new Coordinates(city.lat, city.lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(where);
  params.polarCircleResolution = PolarCircleResolution.AqrabBalad;
  const ramadan = isRamadan(y, mo, d);
  if (method === 'UmmAlQura' && ramadan) params.adjustments.isha = 30;
  const t = new PrayerTimes(where, new Date(y, mo - 1, d), params);
  const out = { ramadan };
  for (const k of ['sunrise', ...PRAYERS]) out[k] = t[k].getTime();
  // On the odd summer night in the north the library's Isha comes out hours too early. The night before is right to a minute or two.
  if (out.isha <= out.maghrib) {
    const eve = new Date(Date.UTC(y, mo - 1, d - 1));
    out.isha = prayerDay(city, eve.getUTCFullYear(), eve.getUTCMonth() + 1, eve.getUTCDate(), opt).isha + DAY;
  }
  if (cache.size > 3000) cache.clear();
  cache.set(key, out);
  return out;
}
/** Local dates of `city` touched by [from, to], plus one day either side. */
export function localDays(city, from, to) {
  const days = [];
  for (let t = from - DAY; t <= to + DAY; t += DAY) { const { y, mo, d } = parts(city.tz, t); days.push([y, mo, d]); }
  return days;
}
/** Every prayer that touches [from, to], with the stretch of time kept free for it. */
export function prayersBetween(city, from, to, opt) {
  const out = [];
  for (const [y, mo, d] of localDays(city, from, to)) {
    const day = prayerDay(city, y, mo, d, opt);
    const friday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay() === 5;
    for (const k of PRAYERS) {
      let keep = opt.keep, name = k;
      if (k === 'dhuhr' && friday) { name = 'jumuah'; keep = Math.max(keep, 60); }
      if (k === 'maghrib' && day.ramadan) { name = 'iftar'; keep = Math.max(keep, 60); }
      const start = day[k], end = start + keep * MIN;
      if (end > from && start < to) out.push({ name, start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
/** How far (in minutes) a meeting falls outside a city's working hours. */
export function outside(city, start, len) {
  const m = parts(city.tz, start).min;
  let best = null;
  for (const shift of [-1440, 0, 1440]) {
    const s = m + shift, before = Math.max(0, city.from - s), after = Math.max(0, s + len - city.to);
    if (!best || before + after < best.mins) best = { mins: before + after, side: before >= after ? 'before' : 'after' };
  }
  return best;
}
export function check(city, start, len, opt) {
  const end = start + len * MIN;
  const clash = prayersBetween(city, start, end, opt)[0];
  if (clash) return { state: 'prayer', prayer: clash };
  const out = outside(city, start, len);
  return out.mins ? { state: out.side, mins: out.mins } : { state: 'free' };
}
export function dayRange(city, date) {
  const [y, mo, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, mo - 1, d + 1));
  return [zoned(city.tz, y, mo, d), zoned(city.tz, next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate())];
}
/**
 * Looks at every quarter hour of the day and returns up to three starts, best first.
 * If nobody's hours overlap, `strict` is false and the picks stay clear of prayers
 * but stretch the working day as little as possible.
 */
export function findTimes(cities, date, opt, now = 0) {
  const [from, to] = dayRange(cities[0], date);
  const busy = cities.map(c => prayersBetween(c, from, to + DAY, opt));
  const slots = [];
  for (let s = from; s < to; s += 15 * MIN) {
    if (s < now) continue;
    const e = s + opt.len * MIN;
    if (busy.some(list => list.some(p => p.start < e && p.end > s))) continue;
    let out = 0, worst = 0, score = 0;
    for (const c of cities) {
      const o = outside(c, s, opt.len).mins;
      out += o; worst = Math.max(worst, o);
      const mid = (c.from + c.to) / 2, at = parts(c.tz, s).min + opt.len / 2;
      score += Math.min(Math.abs(at - mid), 1440 - Math.abs(at - mid));
    }
    if (parts(cities[0].tz, s).min % 30) score += 20;
    slots.push({ start: s, out, score: out ? worst * 50 + out * 10 + score : score });
  }
  const free = slots.filter(s => !s.out);
  const strict = free.length > 0;
  const pool = (strict ? free : slots).sort((a, b) => a.score - b.score);
  const picks = [];
  for (const s of pool) {
    if (picks.length === 3) break;
    if (picks.every(p => Math.abs(p.start - s.start) >= 60 * MIN)) picks.push(s);
  }
  // Stretches of the day in which a meeting could start and finish with everyone free.
  const windows = [];
  for (const s of free.map(f => f.start).sort((a, b) => a - b)) {
    const w = windows.at(-1), e = s + opt.len * MIN;
    if (w && s <= w.last + 15 * MIN) { w.last = s; w.end = e; } else windows.push({ start: s, last: s, end: e });
  }
  return { strict, picks: picks.map(p => p.start), windows, from, to };
}
