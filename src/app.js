import data from './cities.json';
import { STR, METHODS } from './strings.js';
import { MIN, DAY, parts, zoned, isWeekend, prayerDay, prayersBetween, localDays, check, findTimes } from './core.js';

const $ = s => document.querySelector(s);
const COMPACT = document.body.dataset.compact !== undefined;
const SITE = document.body.dataset.site || location.origin + location.pathname;
const MAX = 8;

const ALL = data.cities.map(([id, en, iso, prov, lat, lng, z, ar, alias]) => ({ id, en, iso, prov, lat, lng, tz: data.zones[z], ar, alias }));
const byId = new Map(ALL.map(c => [c.id, c]));
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').toLowerCase()
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Arabic names are also searchable without the leading "ال".
for (const c of ALL) c.key = [c.en, c.ar, c.ar.replace(/^ال/, ''), c.alias, c.id.replace(/-/g, ' ')].filter(Boolean).map(norm);

const make = (id, from = 540, to = 1020) => ({ ...byId.get(id), from, to });
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* blocked inside some frames */ } } };

// ---------- state ----------
const S = { lang: 'en', cities: [], date: '', start: 0, opt: { len: 30, keep: 30, method: 'auto', asr: 'auto' } };
let R; // latest search result
const T = () => STR[S.lang];
const iso = p => `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;

function defaultCities() {
  let tz = 'Asia/Riyadh';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch { /* keep default */ }
  const home = (tz === 'Asia/Riyadh' ? byId.get('jeddah-sa') : ALL.find(c => c.tz === tz)) || byId.get('jeddah-sa');
  const off = c => { const p = parts(c.tz, 0 + Date.now()); return (Date.UTC(p.y, p.mo - 1, p.d, 0, p.min) - Date.now()) / 3600000; };
  const list = [home];
  for (const id of ['london-gb', 'jeddah-sa', 'lahore-pk', 'istanbul-tr', 'new-york-us', 'toronto-ca', 'kuala-lumpur-my', 'jakarta-id', 'dhaka-bd', 'casablanca-ma', 'cairo-eg']) {
    const c = byId.get(id);
    if (list.length < 3 && !list.some(x => x.tz === c.tz) && list.every(x => Math.abs(off(x) - off(c)) <= 5.3)) list.push(c);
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
  if (h.get('m') in METHODS) S.opt.method = h.get('m');
  if (['standard', 'hanafi'].includes(h.get('a'))) S.opt.asr = h.get('a');
  if (STR[h.get('g')]) S.lang = h.get('g');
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
  if (S.lang !== 'en') h.set('g', S.lang);
  return '#' + h.toString().replace(/%7E/g, '~');
}
const link = () => SITE + hash();

// ---------- formatting ----------
const loc = () => S.lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-US';
const fc = {};
const fmt = (tz, o) => fc[loc() + tz + JSON.stringify(o)] ||= new Intl.DateTimeFormat(loc(), { timeZone: tz, ...o });
const time = (c, ms) => fmt(c.tz, { hour: 'numeric', minute: '2-digit' }).format(ms).replace(/\s/g, '\u00a0');
const dayName = (c, ms, o = { weekday: 'long', month: 'long', day: 'numeric' }) => fmt(c.tz, o).format(ms);
const cname = c => S.lang === 'ar' && c.ar ? c.ar : c.en;
const regions = {};
function region(c) {
  if (c.id === 'jerusalem-il') return '';
  if (c.prov) return c.prov;
  regions[S.lang] ||= new Intl.DisplayNames([S.lang], { type: 'region' });
  return regions[S.lang].of(c.iso);
}
const clock = m => { const d = Date.UTC(2020, 0, 1, 0, m === 1440 ? 1439 : m); return fmt('UTC', { hour: 'numeric', minute: '2-digit' }).format(d).replace(/\s/g, '\u00a0'); };

// ---------- drawing ----------
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pct = ms => (ms - R.from) / (R.to - R.from) * 100;
const place = (e, a, b) => { const s = Math.max(0, pct(a)), f = Math.min(100, pct(b)); e.style.insetInlineStart = s + '%'; e.style.width = Math.max(0, f - s) + '%'; return e; };

/** Colours the band with that city's real sky: night, dawn, day, late afternoon, dusk. */
function sky(city) {
  const stops = [];
  for (const [y, mo, d] of localDays(city, R.from, R.to)) {
    const p = prayerDay(city, y, mo, d, S.opt), H = 60 * MIN;
    stops.push([p.fajr - H / 2, 'night'], [p.fajr + H / 3, 'dawn1'], [p.sunrise, 'dawn2'], [p.sunrise + H, 'day'], [p.asr, 'day'], [p.maghrib - H * .8, 'gold'], [p.maghrib, 'dusk'], [(p.maghrib + p.isha) / 2, 'dusk2'], [p.isha, 'night']);
  }
  stops.sort((a, b) => a[0] - b[0]);
  return `linear-gradient(${S.lang === 'ar' ? 'to left' : 'to right'}, ${stops.map(([t, c]) => `var(--${c}) ${pct(t).toFixed(2)}%`).join(', ')})`;
}
function offHours(city) {
  const work = localDays(city, R.from, R.to).map(([y, mo, d]) => [zoned(city.tz, y, mo, d, city.from), zoned(city.tz, y, mo, d, city.to)]).sort((a, b) => a[0] - b[0]);
  const gaps = []; let at = R.from;
  for (const [a, b] of work) { if (b <= R.from || a >= R.to) continue; if (a > at) gaps.push([at, a]); at = Math.max(at, b); }
  if (at < R.to) gaps.push([at, R.to]);
  return gaps;
}
function drawRows() {
  const box = $('#rows'); box.textContent = '';
  for (const c of S.cities) {
    const row = el('div', 'row'); row.dataset.id = c.id;
    const head = el('div', 'head');
    const who = el('div', 'who'); who.append(el('strong', '', cname(c)), el('span', 'region', region(c)));
    const now = el('div', 'now'); now.append(el('span', 'state'), el('span', 'clock'));
    head.append(who, now);
    const band = el('div', 'band'); band.style.backgroundImage = sky(c);
    for (const [a, b] of offHours(c)) band.append(place(el('i', 'off'), a, b));
    for (const p of prayersBetween(c, R.from, R.to, S.opt)) { const n = place(el('i', 'prayer'), p.start, p.end); n.title = `${T().prayers[p.name]} ${time(c, p.start)}`; n.dataset.at = p.start; band.append(n); }
    band.append(el('b', 'mark'));
    row.append(head, band);
    if (!COMPACT) row.append(details(c));
    box.append(row);
  }
}
function details(c) {
  const d = el('details'), t = T();
  d.append(el('summary', '', `${t.hours} ${clock(c.from)} – ${clock(c.to)}`));
  const hrs = el('div', 'hrs');
  for (const [k, label] of [['from', t.from], ['to', t.to]]) {
    const l = el('label', '', label), s = el('select');
    for (let m = k === 'from' ? 0 : 60; m <= (k === 'from' ? 1380 : 1440); m += 30) { const o = el('option', '', m === 1440 ? '24:00' : clock(m)); o.value = m; s.append(o); }
    s.value = c[k];
    s.onchange = () => {
      c[k] = +s.value;
      if (c.from >= c.to) { if (k === 'from') c.to = Math.min(1440, c.from + 60); else c.from = Math.max(0, c.to - 60); }
      openRow = c.id; refresh(true);
    };
    l.append(s); hrs.append(l);
  }
  const list = el('dl', 'times');
  const p = parts(c.tz, S.start), day = prayerDay(c, p.y, p.mo, p.d, S.opt);
  for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) { const g = el('div'); g.append(el('dt', '', T().prayers[k]), el('dd', '', time(c, day[k]))); list.append(g); }
  const body = el('div', 'body'); body.append(hrs, list);
  if (S.cities.length > 1) { const x = el('button', 'quiet', t.remove(cname(c))); x.type = 'button'; x.onclick = () => { S.cities = S.cities.filter(o => o !== c); refresh(true); }; body.append(x); }
  d.append(body);
  d.open = openRow === c.id;
  d.ontoggle = () => { if (d.open) openRow = c.id; else if (openRow === c.id) openRow = null; };
  return d;
}
let openRow = null, urlTimer;

function drawFixed() {
  const t = T();
  document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t.name;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  const strip = $('#shared'); strip.textContent = '';
  for (const w of R.windows) strip.append(place(el('i', 'open'), w.start, w.end));
  strip.append(el('b', 'mark'));
  $('#sharedLabel').textContent = R.windows.length ? t.everyone : t.nobody;
  const axis = $('#axis'); axis.textContent = '';
  for (let h = 0; h <= 24; h += 6) { const s = el('span', '', fmt(S.cities[0].tz, { hour: 'numeric' }).format(Math.min(R.to, R.from + h * 60 * MIN))); axis.append(s); }
  const sug = $('#picks'); sug.textContent = '';
  for (const s of R.picks) { const b = el('button', 'pick', time(S.cities[0], s)); b.type = 'button'; b.dataset.at = s; b.onclick = () => move(s); sug.append(b); }
  const notes = [];
  if (!R.strict) {
    notes.push(t.stretch(S.opt.len));
    const fit = [90, 60, 45, 30, 15].find(n => n < S.opt.len && findTimes(S.cities, S.date, { ...S.opt, len: n }, Date.now()).strict);
    if (fit) { const b = el('button', 'pick', t.shorter(fit)); b.type = 'button'; b.onclick = () => { S.opt.len = fit; refresh(true); }; sug.append(b); }
  }
  const off = S.cities.filter(c => isWeekend(c, S.start));
  if (off.length) notes.push(t.weekend(new Intl.ListFormat(S.lang).format(off.map(cname))));
  if (S.cities.some(c => { const p = parts(c.tz, S.start); return prayerDay(c, p.y, p.mo, p.d, S.opt).ramadan; })) notes.push(t.ramadan);
  $('#notes').textContent = notes.join(' ');
  if (COMPACT) return;
  $('#add').placeholder = t.addPh;
  $('#date').value = S.date; $('#len').value = S.opt.len; $('#keep').value = S.opt.keep;
  fill($('#method'), [['auto', t.methodAuto], ...Object.entries(METHODS).map(([k, v]) => [k, v[S.lang === 'ar' ? 1 : 0]])], S.opt.method);
  fill($('#asr'), [['auto', t.asrAuto], ['standard', t.asrStd], ['hanafi', t.asrHan]], S.opt.asr);
  for (const id of ['#len', '#keep']) for (const o of $(id).options) o.textContent = t.mins(o.value);
}
function fill(sel, items, value) { sel.textContent = ''; for (const [v, l] of items) { const o = el('option', '', l); o.value = v; sel.append(o); } sel.value = value; }

/** Everything that changes while the marker is being dragged. */
function drawTime() {
  const t = T(), first = S.cities[0], end = S.start + S.opt.len * MIN;
  const at = t.inCity(time(first, S.start), cname(first));
  const bad = [];
  S.cities.forEach((c, i) => {
    const row = $('#rows').children[i], v = check(c, S.start, S.opt.len, S.opt);
    if (v.state !== 'free') bad.push([c, v]);
    row.dataset.state = v.state;
    const p0 = parts(first.tz, S.start), p = parts(c.tz, S.start);
    row.querySelector('.clock').textContent = time(c, S.start) + (p.d !== p0.d ? ` ${dayName(c, S.start, { weekday: 'short' })}` : '');
    row.querySelector('.state').textContent = v.state === 'free' ? t.free : v.state === 'prayer' ? `${t.prayers[v.prayer.name]} ${time(c, v.prayer.start)}` : v.state === 'before' ? t.beforeWork : t.afterWork;
    for (const n of row.querySelectorAll('.prayer')) n.classList.toggle('hit', v.state === 'prayer' && +n.dataset.at === v.prayer.start);
  });
  for (const m of document.querySelectorAll('.mark')) place(m, S.start, end);
  // A prayer clash matters more than a stretched working day.
  bad.sort((a, b) => (b[1].state === 'prayer') - (a[1].state === 'prayer') || (b[1].mins || 0) - (a[1].mins || 0));
  const v = $('#verdict');
  let text;
  if (!bad.length) text = S.cities.length > 1 ? t.good(at) : t.goodOne(at);
  else {
    const [c, r] = bad[0];
    text = r.state === 'prayer' ? t.clash(at, t.prayers[r.prayer.name], cname(c)) : t[r.state](at, cname(c));
  }
  v.textContent = text;
  document.body.dataset.ok = !bad.length ? 'yes' : bad[0][1].state === 'prayer' ? 'no' : 'work';
  $('#sub').textContent = bad.length ? `${dayName(first, S.start)}. ${t.drag}` : t.clear(dayName(first, S.start));
  const sl = $('#track');
  sl.setAttribute('aria-valuemin', 0); sl.setAttribute('aria-valuemax', (R.to - R.from) / MIN - 15);
  sl.setAttribute('aria-valuenow', (S.start - R.from) / MIN); sl.setAttribute('aria-valuetext', text); sl.setAttribute('aria-label', t.slider);
  for (const b of $('#picks').children) if (b.dataset.at) b.setAttribute('aria-pressed', +b.dataset.at === S.start);
  if (COMPACT) $('#open').href = link();
  else {
    $('#gcal').href = gcal();
    // Safari allows only 100 address updates in 30 seconds, so wait until the dragging stops.
    clearTimeout(urlTimer); urlTimer = setTimeout(() => history.replaceState(null, '', hash()), 300);
  }
}
function move(ms) {
  const step = 15 * MIN;
  S.start = Math.min(R.to - step, Math.max(R.from, R.from + Math.round((ms - R.from) / step) * step));
  drawTime();
}
/** Recalculate. `best` jumps to the top suggestion. */
function refresh(best) {
  R = findTimes(S.cities, S.date, S.opt, Date.now());
  if (!R.picks.length) R = findTimes(S.cities, S.date, S.opt);
  if (best || S.start < R.from || S.start >= R.to) S.start = R.picks[0] ?? R.from + 12 * 60 * MIN;
  drawFixed(); drawRows(); drawTime();
  if (!COMPACT) store.set('bp', hash());
}

// ---------- sharing ----------
function message() {
  const lines = S.cities.map(c => `${cname(c)}: ${time(c, S.start)} – ${time(c, S.start + S.opt.len * MIN)}, ${dayName(c, S.start, { weekday: 'short', month: 'short', day: 'numeric' })}`);
  return [T().msgTitle, ...lines, link()].join('\n');
}
function gcal() {
  const z = ms => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: T().event, dates: `${z(S.start)}/${z(S.start + S.opt.len * MIN)}`, details: message() });
}
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); $('#fallback').hidden = true; const old = btn.textContent; btn.textContent = T().copied; setTimeout(() => { btn.textContent = T()[btn.dataset.t] || old; }, 1600); }
  catch { const f = $('#fallback'); f.hidden = false; f.value = text; f.focus(); f.select(); $('#notes').textContent = T().copyFail; }
}

// ---------- city search ----------
function search(q) {
  q = norm(q); if (!q) return [];
  const hits = [];
  for (const c of ALL) {
    if (S.cities.some(x => x.id === c.id)) continue;
    const rank = c.key.some(k => k === q) ? 0 : c.key.some(k => k.startsWith(q)) ? 1 : c.key.some(k => k.includes(' ' + q)) ? 2 : 3;
    if (rank < 3) hits.push([rank, c]);
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, 7).map(h => h[1]); // already in population order
}
function setupSearch() {
  const input = $('#add'), list = $('#hits'); let hits = [], on = 0;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const pick = c => {
    input.value = ''; close();
    S.cities.push(make(c.id)); refresh(true);
  };
  const draw = () => {
    list.textContent = '';
    if (!input.value.trim()) return close();
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
    if (S.cities.length >= MAX) { hits = []; list.append(el('li', 'empty', T().full)); return; }
    if (!hits.length) list.append(el('li', 'empty', T().none));
    hits.forEach((c, i) => {
      const li = el('li'); li.id = 'hit' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === on);
      li.append(el('strong', '', cname(c)), el('span', 'region', region(c)));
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
  input.onblur = close; input.onfocus = () => { if (input.value) { hits = search(input.value); draw(); } };
}

// ---------- start ----------
function setupTrack() {
  const track = $('#track'), area = $('.panel'); let down = false;
  const go = e => {
    const r = $('#shared').getBoundingClientRect();
    let f = (e.clientX - r.left) / r.width; if (S.lang === 'ar') f = 1 - f;
    move(R.from + f * (R.to - R.from) - S.opt.len * MIN / 2);
  };
  area.addEventListener('pointerdown', e => {
    if (!e.target.closest('.band')) return;
    down = true; area.setPointerCapture(e.pointerId); go(e);
  });
  area.addEventListener('pointermove', e => { if (down) go(e); });
  for (const k of ['pointerup', 'pointercancel']) area.addEventListener(k, () => { down = false; });
  track.addEventListener('keydown', e => {
    if (e.target !== track) return;
    const fwd = S.lang === 'ar' ? 'ArrowLeft' : 'ArrowRight', back = S.lang === 'ar' ? 'ArrowRight' : 'ArrowLeft';
    const by = { [fwd]: 15, ArrowUp: 15, [back]: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key];
    if (by) { e.preventDefault(); move(S.start + by * MIN); }
  });
}
S.lang = store.get('bp-lang') || ((navigator.language || '').startsWith('ar') ? 'ar' : 'en');
const fromLink = readHash();
if (!fromLink) {
  const saved = !COMPACT || document.body.dataset.remember !== undefined ? store.get('bp') : null;
  if (saved) { const h = new URLSearchParams(saved.slice(1)); for (const p of (h.get('c') || '').split('.')) { const [id, a, b] = p.split('~'); if (byId.has(id)) S.cities.push(b ? make(id, +a, +b) : make(id)); } }
  if (!S.cities.length) S.cities = defaultCities();
}
if (!S.date) S.date = defaultDate(S.cities[0]);
setupTrack();
$('#lang').onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; store.set('bp-lang', S.lang); refresh(false); };
if (COMPACT) $('#next').onclick = () => { const i = R.picks.indexOf(S.start); move(R.picks[(i + 1) % R.picks.length]); };
else {
  setupSearch();
  $('#date').onchange = e => { if (e.target.value) { S.date = e.target.value; refresh(true); } else e.target.value = S.date; };
  $('#len').onchange = e => { S.opt.len = +e.target.value; refresh(true); };
  $('#keep').onchange = e => { S.opt.keep = +e.target.value; refresh(true); };
  $('#method').onchange = e => { S.opt.method = e.target.value; refresh(true); };
  $('#asr').onchange = e => { S.opt.asr = e.target.value; refresh(true); };
  $('#share').onclick = async e => {
    const btn = e.currentTarget;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: T().name, text: $('#verdict').textContent, url: link() }); return; } catch (err) { if (err.name === 'AbortError') return; } }
    copy(link(), btn);
  };
  $('#copy').onclick = e => copy(message(), e.currentTarget);
  addEventListener('hashchange', () => { S.date = ''; if (readHash()) { S.date ||= defaultDate(S.cities[0]); refresh(false); } });
}
refresh(!S.start);
