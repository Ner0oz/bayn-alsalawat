import data from './cities.json';
import flags from './flags.json';
import { STR, METHODS, PROVINCES } from './strings.js';
import { MIN, DAY, FIXED, parts, isWeekend, weekendDays, methodOf, prayerDay, prayersBetween, check, findTimes } from './core.js';
import { inject } from '@vercel/analytics';

const $ = s => document.querySelector(s);
const COMPACT = document.body.dataset.compact !== undefined;
const WIDGET = document.body.dataset.widget !== undefined; // the box on other people's websites
const SITE = document.body.dataset.site || location.origin + location.pathname.replace(/ar\/$/, '');
const MAX = 8;

const ALL = data.cities.map(([id, en, iso, prov, lat, lng, z, ar, alias]) => ({ id, en, iso, prov, lat, lng, tz: FIXED[data.zones[z]] || data.zones[z], zone: data.zones[z], ar, alias }));
const byId = new Map(ALL.map(c => [c.id, c]));
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').toLowerCase()
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Arabic names are also searchable without the leading "ال".
for (const c of ALL) c.key = [c.en, c.ar, c.ar.replace(/^ال/, ''), ...c.alias.split(' | '), c.id.replace(/-/g, ' ')].filter(Boolean).map(norm);

const make = (id, from = 540, to = 1020) => ({ ...byId.get(id), from, to });
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* blocked inside some frames */ } } };

// ---------- state ----------
const S = { lang: 'en', cities: [], date: '', start: 0, opt: { len: 30, keep: 30, method: 'auto', asr: 'auto' } };
let R; // latest search result
let anchor = ''; // date whose week the calendar shows
const T = () => STR[S.lang];
const iso = p => `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;

// Counts visits on the live site only, never in the extension. The part of the address after ? or # holds
// people's cities and meeting time, so it is cut off before anything is sent.
if (COUNT_VISITS && location.hostname === 'baynalsalawat.vercel.app') inject({ beforeSend: e => ({ ...e, url: e.url.split(/[?#]/)[0] }) });

/** The visitor's own city, from the time zone of their device. */
function homeCity() {
  let tz = 'Asia/Riyadh';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch { /* keep default */ }
  // Browsers disagree on some names: India is Asia/Calcutta in one and Asia/Kolkata in another.
  const real = z => { try { return new Intl.DateTimeFormat('en', { timeZone: z }).resolvedOptions().timeZone; } catch { return z; } };
  let same = ALL.filter(c => c.zone === tz);
  if (!same.length) { const zones = new Set(data.zones.filter(z => real(z) === real(tz))); same = ALL.filter(c => zones.has(c.zone)); }
  const name = tz.split('/').pop().toLowerCase().replace(/_/g, '-');
  return same.find(c => c.id.startsWith(name + '-')) || same[0] || byId.get('riyadh-sa');
}
/** Three cities in three countries: Riyadh, the visitor's own city when their work hours can meet, then others that fit. */
function defaultCities() {
  const off = c => { const p = parts(c.tz, 0 + Date.now()); return (Date.UTC(p.y, p.mo - 1, p.d, 0, p.min) - Date.now()) / 3600000; };
  const list = [byId.get('riyadh-sa')];
  for (const id of [homeCity().id, 'london-gb', 'lahore-pk', 'istanbul-tr', 'new-york-us', 'toronto-ca', 'kuala-lumpur-my', 'jakarta-id', 'dhaka-bd', 'casablanca-ma', 'cairo-eg']) {
    const c = byId.get(id);
    if (list.length < 3 && !list.some(x => x.tz === c.tz || x.iso === c.iso) && list.every(x => Math.abs(off(x) - off(c)) <= 5.3)) list.push(c);
  }
  return list.map(c => make(c.id));
}
function defaultDate(city) {
  for (let t = Date.now() + DAY; ; t += DAY) { const p = parts(city.tz, t); if (p.wd >= 1 && p.wd <= 4) return iso(p); }
}
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const cities = [];
  for (const part of (h.get('c') || '').split('.')) {
    const [id, from, to] = part.split('~');
    if (!byId.has(id) || cities.some(c => c.id === id) || cities.length >= MAX) continue;
    const ok = from >= 0 && to <= 1440 && +from < +to;
    cities.push(ok ? make(id, +from, +to) : make(id));
  }
  if (!cities.length) return false;
  S.cities = cities;
  if (/^\d{4}-\d\d-\d\d$/.test(h.get('d')) && !isNaN(Date.parse(h.get('d')))) S.date = h.get('d');
  if ([15, 30, 45, 60, 90, 120].includes(+h.get('l'))) S.opt.len = +h.get('l');
  if ([15, 20, 30, 45, 60].includes(+h.get('k'))) S.opt.keep = +h.get('k');
  if (Object.hasOwn(METHODS, h.get('m'))) S.opt.method = h.get('m');
  if (['standard', 'hanafi'].includes(h.get('a'))) S.opt.asr = h.get('a');
  if (Object.hasOwn(STR, h.get('g'))) S.lang = h.get('g');
  const t = +h.get('t') * MIN;
  if (t > 0) S.start = t;
  return true;
}
function hash() {
  const h = new URLSearchParams();
  h.set('c', S.cities.map(c => c.from === 540 && c.to === 1020 ? c.id : `${c.id}~${c.from}~${c.to}`).join('.'));
  h.set('d', S.date); h.set('t', S.start / MIN); h.set('l', S.opt.len); h.set('k', S.opt.keep);
  if (S.opt.method !== 'auto') h.set('m', S.opt.method);
  if (S.opt.asr !== 'auto') h.set('a', S.opt.asr);
  if (S.lang !== 'en' || document.body.dataset.lang) h.set('g', S.lang);
  return '#' + h.toString().replace(/%7E/g, '~');
}
/** Arabic links go to the Arabic page, so their preview is in Arabic too. */
const link = () => SITE + (S.lang === 'ar' ? 'ar/' : '') + hash();

// ---------- formatting ----------
const loc = () => S.lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-US';
const fc = {};
const fmt = (tz, o) => fc[loc() + tz + JSON.stringify(o)] ||= new Intl.DateTimeFormat(loc(), { timeZone: tz, ...o });
const time = (c, ms) => fmt(c.tz, { hour: 'numeric', minute: '2-digit' }).format(ms).replace(/\s/g, '\u00a0');
const dayName = (c, ms, o = { weekday: 'long', month: 'long', day: 'numeric' }) => fmt(c.tz, o).format(ms);
const cname = c => S.lang === 'ar' && c.ar ? c.ar : c.en;
const regions = {};
function region(c) {
  if (c.id === 'jerusalem-il' || !c.prov) return country(c);
  return S.lang === 'ar' ? PROVINCES[c.prov] || country(c) : c.prov;
}
function country(c) {
  if (c.id === 'jerusalem-il') return '';
  regions[S.lang] ||= new Intl.DisplayNames([S.lang], { type: 'region' });
  return regions[S.lang].of(c.iso);
}
const clock = m => { const d = Date.UTC(2020, 0, 1, 0, m === 1440 ? 1439 : m); return fmt('UTC', { hour: 'numeric', minute: '2-digit' }).format(d).replace(/\s/g, '\u00a0'); };

// ---------- drawing ----------
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const btn = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const names = list => new Intl.ListFormat(S.lang).format(list);
let openRow = null;

function drawCities() {
  const box = $('#cities'), t = T(); box.textContent = '';
  for (const c of S.cities) {
    const row = el('div', 'city'), line = el(COMPACT ? 'div' : 'button', 'line');
    const who = el('span', 'who'); const info = el('span', 'info'); info.append(el('span', 'region'), el('span', 'state')); who.append(el('strong', '', cname(c)), info);
    line.append(flag(c), who, el('span', 'clock'));
    const top = el('div', 'top'); top.append(line); row.append(top);
    if (!COMPACT && S.cities.length > 1) {
      const x = btn('x', '', () => {
        const i = S.cities.indexOf(c);
        S.cities = S.cities.filter(o => o !== c); if (openRow === c.id) openRow = null; refresh(true);
        (document.querySelectorAll('.x')[Math.min(i, S.cities.length - 1)] || $('.line')).focus({ preventScroll: true });
      });
      x.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      x.title = `${t.remove} ${cname(c)}`; x.setAttribute('aria-label', x.title);
      top.append(x);
    }
    if (!COMPACT) {
      line.type = 'button';
      const body = details(c); body.id = 'more-' + c.id; body.hidden = openRow !== c.id;
      line.setAttribute('aria-expanded', !body.hidden); line.setAttribute('aria-controls', body.id);
      line.onclick = () => { openRow = openRow === c.id ? null : c.id; drawCities(); drawTime(); $(`[aria-controls="${body.id}"]`).focus(); };
      row.append(body);
    }
    box.append(row);
  }
}
function details(c) {
  const t = T(), body = el('div', 'body'), hrs = el('div', 'hrs');
  for (const [k, label] of [['from', t.workFrom], ['to', t.workTo]]) {
    const l = el('label', '', label), s = el('select');
    for (let m = k === 'from' ? 0 : 60; m <= (k === 'from' ? 1380 : 1440); m += 30) { const o = el('option', '', m === 1440 ? '24:00' : clock(m)); o.value = m; s.append(o); }
    s.value = c[k];
    s.onchange = () => {
      c[k] = +s.value;
      if (c.from >= c.to) { if (k === 'from') c.to = Math.min(1440, c.from + 60); else c.from = Math.max(0, c.to - 60); }
      refresh(true);
    };
    l.append(s); hrs.append(l);
  }
  const list = el('dl', 'times'), p = parts(c.tz, S.start), day = prayerDay(c, p.y, p.mo, p.d, S.opt);
  for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) { const g = el('div'); g.append(el('dt', '', t.prayers[k]), el('dd', '', time(c, day[k]))); list.append(g); }
  const facts = el('dl', 'facts'), first = S.cities[0], a = parts(first.tz, S.start), gap = (Date.UTC(p.y, p.mo - 1, p.d, 0, p.min) - Date.UTC(a.y, a.mo - 1, a.d, 0, a.min)) / 3600000;
  const hours = new Intl.NumberFormat(loc(), { style: 'unit', unit: 'hour', unitDisplay: 'long' }).format(Math.abs(gap));
  const weekday = d => fmt('UTC', { weekday: 'long' }).format(Date.UTC(2023, 0, 1 + d)); // 1 January 2023 was a Sunday
  const rows = [[t.weekendIs, names(weekendDays(c).map(weekday))], [t.method, METHODS[methodOf(c, S.opt)][S.lang === 'ar' ? 1 : 0]]];
  if (c !== first) rows.unshift([t.difference, !gap ? t.same(cname(first)) : gap > 0 ? t.ahead(hours, cname(first)) : t.behind(hours, cname(first))]);
  for (const [k, v] of rows) facts.append(el('dt', '', k), el('dd', '', v));
  body.append(list, facts, hrs);
  if (c !== first) {
    const acts = el('div', 'acts');
    acts.append(btn('text', t.makeFirst(cname(c)), () => { S.cities = [c, ...S.cities.filter(o => o !== c)]; refresh(true); }));
    body.append(acts);
  }
  return body;
}

// One week of days. Those with a time that suits everyone are bold.
const utc = d => new Date(d + 'T00:00:00Z');
const plus = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const today = () => iso(parts(S.cities[0].tz, Date.now()));
const pickDay = d => { S.date = anchor = d; refresh(true); };
function drawCalendar() {
  const box = $('#days'), sunday = plus(anchor, -utc(anchor).getUTCDay()), now = today();
  $('#month').textContent = fmt('UTC', { month: 'long', year: 'numeric' }).format(utc(anchor));
  $('#prev').disabled = sunday <= now;
  box.textContent = '';
  for (let i = 0; i < 7; i++) {
    const d = plus(sunday, i), b = btn('day', '', () => { pickDay(d); $(`[data-day="${d}"]`).focus(); });
    b.append(el('small', '', fmt('UTC', { weekday: S.lang === 'ar' ? 'narrow' : 'short' }).format(utc(d))), el('span', '', +d.slice(8)));
    b.dataset.day = d; b.disabled = d < now; b.setAttribute('aria-pressed', d === S.date);
    b.setAttribute('aria-label', fmt('UTC', { weekday: 'long', day: 'numeric', month: 'long' }).format(utc(d)));
    if (!b.disabled) { const r = findTimes(S.cities, d, S.opt, Date.now()); b.disabled = !r.picks.length; b.classList.toggle('open', r.strict && !S.cities.some(c => isWeekend(c, r.picks[0]))); }
    box.append(b);
  }
}
function turn(by) { anchor = plus(anchor, by * 7); if (anchor < today()) anchor = today(); drawCalendar(); }

function drawSlots() {
  const box = $('#slots'), t = T(), first = S.cities[0]; box.textContent = '';
  $('#slotsZone').textContent = t.timesIn(cname(first));
  const slot = s => { const b = btn('slot', time(first, s), () => { S.start = s; drawCities(); drawTime(); }); b.dataset.at = s; return b; };
  if (R.strict) {
    let free = R.windows.flatMap(w => { const a = []; for (let x = w.start; x <= w.last; x += 15 * MIN) a.push(x); return a; });
    // Quarter hours only matter when there is little to choose from.
    if (free.length > 8) free = free.filter(x => parts(first.tz, x).min % 30 === 0 || x === S.start);
    for (const x of free) box.append(slot(x));
    if (!COMPACT) box.append(el('p', 'hint', t.clear));
  } else {
    box.append(el('p', 'why', t.stretch(S.opt.len)));
    const fit = [90, 60, 45, 30, 15].find(n => n < S.opt.len && findTimes(S.cities, S.date, { ...S.opt, len: n }, Date.now()).strict);
    if (fit) box.append(btn('text', t.shorter(fit), () => { S.opt.len = fit; refresh(true); }));
    for (const s of [...R.picks].sort((a, b) => a - b)) box.append(slot(s));
  }
}
function drawFixed() {
  const t = T();
  document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t.name;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  $('#prev').setAttribute('aria-label', t.prev); $('#nextp').setAttribute('aria-label', t.nextp);
  const notes = [], off = S.cities.filter(c => isWeekend(c, S.start));
  if (off.length) notes.push(t.weekend(names(off.map(cname))));
  if (S.cities.some(c => { const p = parts(c.tz, S.start); return prayerDay(c, p.y, p.mo, p.d, S.opt).ramadan; })) notes.push(t.ramadan);
  $('#notes').textContent = notes.join(' ');
  if (COMPACT) return;
  $('#link').placeholder = t.linkPh; $('#link').setAttribute('aria-label', t.linkPh); if ($('#link').value) drawLink();
  $('#add').placeholder = t.addPh; $('#add').setAttribute('aria-label', t.add);
  $('#date').value = S.date; $('#date').min = today(); for (const b of document.querySelectorAll('#len button')) { b.setAttribute('aria-pressed', +b.value === S.opt.len); b.setAttribute('aria-label', t.mins(+b.value)); }
  $('#keep').value = S.opt.keep;
  for (const o of $('#keep').options) o.textContent = t.mins(o.value);
  fill($('#method'), [['auto', t.methodAuto], ...Object.entries(METHODS).map(([k, v]) => [k, v[S.lang === 'ar' ? 1 : 0]])], S.opt.method);
  fill($('#asr'), [['auto', t.asrAuto], ['standard', t.asrStd], ['hanafi', t.asrHan]], S.opt.asr);
}
function fill(sel, items, value) { sel.textContent = ''; for (const [v, l] of items) { const o = el('option', '', l); o.value = v; sel.append(o); } sel.value = value; }

/** The country is always written next to it, so the picture itself needs no description. */
function flag(c) {
  const e = el('span', 'flag');
  if (country(c)) { const i = el('img'); i.alt = ''; i.src = 'data:image/svg+xml,' + encodeURIComponent(flags[c.iso]); e.append(i); }
  return e;
}
/** Everything that follows the chosen time. */
function drawTime() {
  const t = T(), first = S.cities[0], home = parts(first.tz, S.start);
  S.cities.forEach((c, i) => {
    const row = $('#cities').children[i], v = check(c, S.start, S.opt.len, S.opt), p = parts(c.tz, S.start);
    row.dataset.state = v.state;
    const clk = row.querySelector('.clock'); clk.textContent = time(c, S.start);
    if (p.d !== home.d) clk.append(el('small', '', dayName(c, S.start, { weekday: 'long' })));
    const next = prayersBetween(c, S.start, S.start + DAY, S.opt).find(x => x.start >= S.start);
    row.querySelector('.region').textContent = country(c);
    row.querySelector('.state').textContent = v.state === 'prayer' ? t.during(t.prayers[v.prayer.name], time(c, v.prayer.start))
      : v.state !== 'free' ? t[v.state] : t.next(t.prayers[next.name], time(c, next.start));
  });
  if (WIDGET && drawTime.last !== S.start) { $('#calMenu').hidden = true; $('#picked').hidden = true; drawTime.last = S.start; }
  for (const b of document.querySelectorAll('#slots .slot')) b.setAttribute('aria-pressed', +b.dataset.at === S.start);
  if (COMPACT) { $('#open').href = link(); return; }
  const range = fmt(first.tz, { hour: 'numeric', minute: '2-digit' }).formatRange(S.start, S.start + S.opt.len * MIN);
  $('#verdict').textContent = `${dayName(first, S.start)}${t.comma} ${t.inCity(range, cname(first))}`;
  setCalendars();
  try { history.replaceState(null, '', hash()); } catch { /* blocked inside some apps */ }
}
/** Recalculate. `best` jumps to the top suggestion. */
function refresh(best) {
  R = findTimes(S.cities, S.date, S.opt, Date.now());
  // Just before midnight today has nothing left, so the next day takes over.
  if (!R.picks.length && best && S.date === today()) { S.date = anchor = plus(S.date, 1); R = findTimes(S.cities, S.date, S.opt); }
  if (!R.picks.length) R = findTimes(S.cities, S.date, S.opt);
  if (best || S.start < R.from || S.start >= R.to) S.start = R.picks[0] ?? R.from + 12 * 60 * MIN;
  drawFixed(); drawCities(); drawCalendar(); drawSlots(); drawTime();
  if (!COMPACT && !WIDGET) store.set('bp', hash());
}

// ---------- sharing ----------
/** The person's own Zoom, Meet or Teams link. Kept in memory only: it can hold a passcode, so it is never saved or put in our share link. */
let meeting = '';
/** Finds the link in what was pasted, even when it is a whole Zoom or Teams invitation. */
function findLink(text) {
  const all = (text.match(/https?:\/\/[^\s<>"]+/gi) || []).map(u => u.replace(/[).,،]+$/, ''));
  const known = /zoom\.(us|com)\/|zoomgov\.com\/|meet\.google\.com\/|teams\.(microsoft|live)\.com\/|webex\.com\//i;
  const bare = text.trim().match(/^(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S+$/i);
  return all.find(u => known.test(u)) || all[0] || (bare ? 'https://' + bare[0] : '');
}
function drawLink() {
  const t = T(), typed = $('#link').value.trim();
  meeting = findLink(typed);
  $('#linkMsg').textContent = !typed ? '' : meeting ? t.linkOk : t.linkBad;
  $('#link').setAttribute('aria-invalid', !!typed && !meeting);
  $('#linkNew').hidden = !!typed;
  setCalendars();
}
function message() {
  const lines = S.cities.map(c => `${cname(c)}: ${time(c, S.start)} – ${time(c, S.start + S.opt.len * MIN)}${T().comma} ${dayName(c, S.start, { weekday: 'short', month: 'short', day: 'numeric' })}`);
  return [T().msgTitle, ...lines, ...(meeting ? [`${T().join}: ${meeting}`] : [])].join('\n');
}
/** `more` holds extra settings, such as asking Google for a new Meet link. */
function gcal(more) {
  const z = ms => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: T().event, dates: `${z(S.start)}/${z(S.start + S.opt.len * MIN)}`, details: message(), ...(meeting && { location: meeting }), ...more });
}
/** A calendar file, for Apple Calendar and anything else that opens .ics. */
function ics() {
  const z = ms => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const esc = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  // Lines may be 75 bytes at most, and an Arabic letter takes two.
  const fold = l => l.match(/.{1,34}/gu).join('\r\n ');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bayn Alsalawat//EN', 'BEGIN:VEVENT', `UID:${S.start}-${S.cities.map(c => c.id).join('.')}`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(S.start)}`, `DTEND:${z(S.start + S.opt.len * MIN)}`, `SUMMARY:${esc(T().event)}`, `DESCRIPTION:${esc(message())}`, ...(meeting ? [`LOCATION:${esc(meeting)}`, `URL:${meeting}`] : []), 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
function setCalendars() {
  $('#gcal').href = gcal();
  $('#meet').href = gcal({ vcon: 'meet' });
  $('#wa').href = 'https://wa.me/?text=' + encodeURIComponent(message());
  // Outlook shows a plus sign as typed, so spaces are sent as %20.
  const q = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: T().event, startdt: new Date(S.start).toISOString().replace('.000', ''), enddt: new Date(S.start + S.opt.len * MIN).toISOString().replace('.000', ''), body: message().replace(/\n/g, '<br>'), ...(meeting && { location: meeting }) }).toString().replace(/\+/g, '%20');
  $('#outlook').href = 'https://outlook.live.com/calendar/0/deeplink/compose?' + q;
  // Teams wants the time zone written as an offset.
  const at = ms => new Date(ms).toISOString().replace('.000Z', '+00:00');
  $('#teams').href = 'https://teams.microsoft.com/l/meeting/new?' + new URLSearchParams({ subject: T().event, startTime: at(S.start), endTime: at(S.start + S.opt.len * MIN), content: message() }).toString().replace(/\+/g, '%20');
  $('#office').href = 'https://outlook.office.com/calendar/0/deeplink/compose?' + q;
}
function saveIcs() {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([ics()], { type: 'text/calendar' })); a.download = 'meeting.ics';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** The one line a company pastes into its page. */
const siteCode = () => `<script src="${new URL('widget.js', SITE)}" data-cities="${S.cities.map(c => c.from === 540 && c.to === 1020 ? c.id : `${c.id}~${c.from}~${c.to}`).join('.')}" data-lang="${S.lang}"></script>`;
async function copy(text, btn) {
  const f = $('#fallback');
  let ok = true;
  try { await navigator.clipboard.writeText(text); }
  catch { // blocked in some in-app browsers, where the older way often still works
    f.hidden = false; f.value = text; f.focus(); f.select();
    ok = document.execCommand('copy');
  }
  if (!ok) { $('#notes').textContent = T().copyFail; return; }
  if (!f.hidden) { f.hidden = true; btn.focus(); }
  btn.textContent = T().copied; setTimeout(() => { btn.textContent = T()[btn.dataset.t]; }, 1600);
}

// ---------- city search ----------
/** Typing mistakes between `q` and the closest beginning of `k`, giving up above `max`. */
function typos(q, k, max) {
  let prev2, prev = Array.from({ length: Math.min(k.length, q.length + max) + 1 }, (_, i) => i);
  for (let i = 1; i <= q.length; i++) {
    const row = [i];
    for (let j = 1; j < prev.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] !== k[j - 1]));
      if (i > 1 && j > 1 && q[i - 1] === k[j - 2] && q[i - 2] === k[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    prev2 = prev; prev = row;
  }
  return Math.min(...prev);
}
/** Looks through English and Arabic names together. The page then shows them in its own language. */
function search(q) {
  q = norm(q); if (!q) return [];
  const hits = [], left = ALL.filter(c => !S.cities.some(x => x.id === c.id));
  for (const c of left) {
    const rank = c.key.some(k => k === q) ? 0 : c.key.some(k => k.startsWith(q)) ? 1 : c.key.some(k => k.includes(' ' + q)) ? 2 : 3;
    if (rank < 3) hits.push([rank, c]);
  }
  // Guessing at typing mistakes would only confuse when the city is already on the list.
  if (!hits.length && S.cities.some(c => c.key.some(k => k.startsWith(q)))) return [];
  if (hits.length < 3 && q.length > 3) {
    const max = q.length > 7 ? 2 : 1, found = new Set(hits.map(h => h[1]));
    for (const c of left) {
      if (found.has(c)) continue;
      const n = Math.min(...c.key.map(k => k[0] === q[0] ? typos(q, k, max) : 9));
      if (n <= max) hits.push([3 + n, c]);
    }
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, 7).map(h => h[1]); // already in population order
}
function setupSearch() {
  const input = $('#add'), list = $('#hits'); let hits = [], on = 0;
  let later;
  const close = () => { clearTimeout(later); list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  // On a phone the keyboard hides the lower half of the screen, so the list keeps to what is left.
  const screen = window.visualViewport, touch = matchMedia('(pointer: coarse)').matches;
  const fit = () => { if (screen) list.style.maxHeight = Math.min(320, Math.max(150, screen.offsetTop + screen.height - input.getBoundingClientRect().bottom - 16)) + 'px'; };
  screen?.addEventListener('resize', () => { if (!list.hidden) fit(); });
  const pick = c => {
    input.value = ''; close();
    S.cities.push(make(c.id)); refresh(true);
  };
  const draw = () => {
    list.textContent = '';
    if (!input.value.trim()) return close();
    clearTimeout(later); list.hidden = false; input.setAttribute('aria-expanded', 'true'); fit();
    if (S.cities.length >= MAX) { hits = []; list.append(el('li', 'empty', T().full)); return; }
    if (!hits.length) {
      const q = norm(input.value), have = S.cities.find(c => c.key.some(k => k.startsWith(q)));
      list.append(el('li', 'empty', have ? T().already(cname(have)) : T().none));
    }
    hits.forEach((c, i) => {
      const li = el('li'); li.id = 'hit' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === on);
      // The space matters: without it Arabic letters join across the two names.
      li.append(flag(c), el('strong', '', cname(c)), ' ', el('span', 'region', region(c)));
      li.onpointerdown = e => e.preventDefault(); li.onclick = () => pick(c);
      list.append(li);
    });
    if (hits.length) input.setAttribute('aria-activedescendant', 'hit' + on);
  };
  input.oninput = () => { hits = search(input.value); on = 0; draw(); };
  input.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (hits.length) { on = (on + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; draw(); } e.preventDefault(); }
    else if (e.key === 'Enter' && hits[on]) { e.preventDefault(); pick(hits[on]); }
    else if (e.key === 'Escape') close();
  };
  // Browsers inside apps such as X can leave the field before the tap on a city arrives, so the list waits a moment.
  input.onblur = () => { clearTimeout(later); later = setTimeout(close, 300); };
  input.onfocus = () => {
    clearTimeout(later);
    if (touch) setTimeout(() => { input.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 250);
    if (input.value) { hits = search(input.value); draw(); } };
}

// ---------- start ----------
S.lang = document.body.dataset.lang || store.get('bp-lang') || ((navigator.language || '').startsWith('ar') ? 'ar' : 'en');
const fromLink = readHash();
if (!fromLink) {
  const saved = !COMPACT || document.body.dataset.remember !== undefined ? store.get('bp') : null;
  if (saved) { const h = new URLSearchParams(saved.slice(1)); for (const p of (h.get('c') || '').split('.')) { const [id, a, b] = p.split('~'); if (byId.has(id)) S.cities.push(b ? make(id, +a, +b) : make(id)); } }
  if (!S.cities.length) S.cities = defaultCities();
}
// On someone else's website, the visitor's own city goes first.
if (WIDGET && new URLSearchParams(location.hash.slice(1)).get('v') === '1') {
  const me = make(homeCity().id);
  if (S.cities.length < MAX && !S.cities.some(c => c.tz === me.tz)) S.cities.unshift(me);
}
if (!S.date) S.date = defaultDate(S.cities[0]);
anchor = S.date;
$('#prev').onclick = () => turn(-1); $('#nextp').onclick = () => turn(1);
$('#lang').onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; store.set('bp-lang', S.lang); refresh(false); };
if (!COMPACT) {
  setupSearch();
  $('#date').onchange = e => { if (e.target.value >= today()) pickDay(e.target.value); else e.target.value = S.date; };
  $('#len').onclick = e => { const b = e.target.closest('button'); if (b) { S.opt.len = +b.value; refresh(true); } };
  $('#keep').onchange = e => { S.opt.keep = +e.target.value; refresh(true); };
  $('#method').onchange = e => { S.opt.method = e.target.value; refresh(true); };
  $('#asr').onchange = e => { S.opt.asr = e.target.value; refresh(true); };
  $('#share').onclick = async e => {
    const btn = e.currentTarget;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: T().name, text: $('#verdict').textContent, url: link() }); return; } catch (err) { if (err.name === 'AbortError') return; } }
    copy(link(), btn);
  };
  $('#cal').onclick = e => { const m = $('#calMenu'); m.hidden = !m.hidden; e.currentTarget.setAttribute('aria-expanded', !m.hidden); };
  $('#ics').onclick = saveIcs;
  $('#site').onclick = e => copy(siteCode(), e.currentTarget);
  $('#link').oninput = drawLink;
  // A one-line field joins the lines of a pasted invitation, which would glue the next word to the link.
  $('#link').onpaste = e => {
    const text = e.clipboardData?.getData('text') || '';
    if (/[\r\n]/.test(text.trim())) { e.preventDefault(); e.target.value = findLink(text) || text.replace(/\s+/g, ' ').trim(); drawLink(); }
  };
  // Phones and most computers have a share menu. Without one, the main button copies instead.
  const canShare = !!navigator.share && !document.body.classList.contains('popup');
  if (!canShare) { $('#send').dataset.t = 'copyInvite'; $('#copy').hidden = true; $('#wa').hidden = false; }
  const wrongLink = () => { if ($('#link').value.trim() && !meeting) { $('#link').focus(); return true; } };
  $('#copy').onclick = e => { if (!wrongLink()) copy(message(), e.currentTarget); };
  $('#send').onclick = async e => {
    const button = e.currentTarget;
    if (wrongLink()) return;
    if (!WIDGET) {
      if (canShare) { try { await navigator.share({ text: message() }); return; } catch (err) { if (err.name === 'AbortError') return; } }
      return copy(message(), button);
    }
    $('#calMenu').hidden = false; $('#picked').hidden = false;
    parent.postMessage({ meeting: 'pick', detail: { start: new Date(S.start).toISOString(), end: new Date(S.start + S.opt.len * MIN).toISOString(), minutes: S.opt.len, text: message(), cities: S.cities.map(c => ({ id: c.id, name: cname(c), time: time(c, S.start) })) } }, '*');
  };
  if (WIDGET) {
    $('#send').dataset.t = 'pick';
    new ResizeObserver(() => parent.postMessage({ meeting: 'size', height: Math.ceil(document.body.getBoundingClientRect().height) }, '*')).observe(document.body);
  }
  addEventListener('hashchange', () => { S.date = ''; if (readHash()) { S.date ||= defaultDate(S.cities[0]); anchor = S.date; refresh(false); } });
}
refresh(!S.start);
